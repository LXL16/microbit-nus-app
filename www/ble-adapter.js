/*
 * BLE adapter: unifies Web Bluetooth (browser) and Capacitor BLE plugin (app).
 *
 * In the browser: uses navigator.bluetooth.* as before.
 * In the Capacitor app: uses @capacitor-community/bluetooth-le (native BLE),
 * because Android WebView has no navigator.bluetooth.
 *
 * Exposes a Web-Bluetooth-like surface used by index.html:
 *   BLE.requestDevice() -> device { name, gatt, addEventListener() }
 *   device.gatt.connect() / .disconnect() / .connected
 *   gatt.getPrimaryService(uuid) -> service.getCharacteristic(uuid)
 *   characteristic.startNotifications() + addEventListener('characteristicvaluechanged')
 *   characteristic.writeValueWithResponse(Uint8Array)
 */
(function (global) {
  'use strict';

  // Detect native platform: Capacitor injects window.Capacitor.
  const IS_NATIVE = !!(global.Capacitor && global.Capacitor.isNativePlatform &&
                       global.Capacitor.isNativePlatform());

  if (!IS_NATIVE) {
    // Web Bluetooth has no way to query whether the phone's radio is on, so
    // the browser path reports null ("cannot pre-check") and relies on the
    // error text from navigator.bluetooth.requestDevice().
    global.NUSAdapter = { native: false, BleClient: null, isBluetoothEnabled: async () => null };
    return;   // browser uses navigator.bluetooth directly
  }

  const Bc = global.BluetoothLePlugin;   // from @capacitor-community/bluetooth-le bundle
  if (!Bc) {
    console.error('[NUSAdapter] BluetoothLePlugin not loaded');
    global.NUSAdapter = { native: true, error: 'plugin missing' };
    return;
  }

  const BleClient = Bc.BleClient;
  const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

  let currentDeviceId = null;
  let initialized = false;
  const listeners = { disconnected: [], notify: [] };

  function dataViewToBytes(dv) {
    return new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
  }
  function bytesToDataView(bytes) {
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    return new DataView(buf);
  }
  function fireDisconnect() {
    listeners.disconnected.slice().forEach(fn => { try { fn(); } catch (e) {} });
    // A remote disconnect (phone side) also ends the notify subscription.
    // Clear notify listeners so a reconnect doesn't stack duplicates.
    listeners.notify.length = 0;
    listeners.disconnected.length = 0;
  }
  function fireNotify(bytes) {
    const fakeEvent = {
      target: {
        value: new DataView(bytes.buffer.slice(0))   // mimic BluetoothRemoteGATTCharacteristic.value
      }
    };
    listeners.notify.forEach(fn => fn(fakeEvent));
  }

  const adapter = {
    native: true,
    BleClient: BleClient,

    // Ask the OS whether Bluetooth is actually on. Returns true/false on the
    // native app, null when it cannot be determined. Without this, a phone
    // with Bluetooth switched off just "finds no devices" and the user blames
    // the board.
    async isBluetoothEnabled() {
      try {
        if (!initialized) {
          await BleClient.initialize({ androidNeverForLocation: true });
          initialized = true;
        }
        return !!(await BleClient.isEnabled());
      } catch (e) {
        return null;   // unknown: let requestDevice() report the real error
      }
    },

    async requestDevice(options) {
      if (!initialized) {
        await BleClient.initialize({ androidNeverForLocation: true });
        initialized = true;
      }
      const dev = await BleClient.requestDevice({
        services: [SERVICE],
        optionalServices: [SERVICE]
      });
      currentDeviceId = dev.deviceId;
      return {
        name: dev.name || 'microbit',
        deviceId: dev.deviceId,
        gatt: makeGatt(dev.deviceId),
        addEventListener(type, fn) {
          if (type === 'gattserverdisconnected') listeners.disconnected.push(fn);
        },
        removeEventListener(type, fn) {
          const arr = listeners.disconnected;
          const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1);
        }
      };
    }
  };

  function makeGatt(deviceId) {
    return {
      connected: false,
      async connect() {
        // Actually create the native GATT link. requestDevice() only picks
        // the device; without connect() every read/write fails with
        // "not connected to device".
        await BleClient.connect(deviceId, (id) => {
          if (id === deviceId) {
            this.connected = false;
            fireDisconnect();
          }
        });
        this.connected = true;
        return this;
      },
      async disconnect() {
        // Keep 'disconnected' listeners intact: the page's onDisconnected()
        // must still run to reset buttons/status, otherwise the button looks
        // dead even though the native link was actually dropped.
        // Only notify listeners are cleared here to avoid stacking duplicates.
        listeners.notify.length = 0;
        try { await BleClient.stopNotifications(deviceId, SERVICE, TX); } catch (e) {}
        try { await BleClient.disconnect(deviceId); } catch (e) {}
        this.connected = false;
        currentDeviceId = null;
        // Some native plugins don't invoke the disconnect callback for a local
        // disconnect; fire it explicitly so the UI always updates. A late
        // native callback is harmless (fireDisconnect clears the arrays).
        fireDisconnect();
      },
      async getPrimaryService(uuid) {
        return {
          uuid,
          async getCharacteristic(charUuid) {
            if (charUuid.toUpperCase() === TX.toUpperCase()) {
              return {
                uuid: TX,
                async startNotifications() {
                  await BleClient.startNotifications(deviceId, SERVICE, TX, (value) => {
                    fireNotify(dataViewToBytes(value));
                  });
                },
                async stopNotifications() {
                  await BleClient.stopNotifications(deviceId, SERVICE, TX);
                },
                addEventListener(type, fn) {
                  if (type === 'characteristicvaluechanged') listeners.notify.push(fn);
                },
                removeEventListener(type, fn) {
                  const arr = listeners.notify;
                  const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1);
                }
              };
            }
            // RX and any other characteristic: write
            return {
              uuid: charUuid,
              async writeValueWithResponse(bytes) {
                await BleClient.write(deviceId, SERVICE, charUuid, bytesToDataView(bytes));
              },
              async writeValueWithoutResponse(bytes) {
                await BleClient.writeWithoutResponse(deviceId, SERVICE, charUuid, bytesToDataView(bytes));
              }
            };
          }
        };
      }
    };
  }

  global.NUSAdapter = adapter;
})(window);
