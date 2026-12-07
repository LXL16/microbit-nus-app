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
    global.NUSAdapter = { native: false, BleClient: null };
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
  }
  function fireNotify(bytes) {
    // Copy ONLY the view's bytes (bytes.buffer may include a larger backing
    // buffer with stale data; slicing from 0 leaked garbage into the terminal).
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const fakeEvent = { target: { value: new DataView(copy.buffer) } };
    listeners.notify.slice().forEach(fn => { try { fn(fakeEvent); } catch (e) {} });
  }

  const adapter = {
    native: true,
    BleClient: BleClient,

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
        await BleClient.disconnect(deviceId);
        this.connected = false;
        currentDeviceId = null;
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

  // Catch any uncaught JS error so the WebView doesn't silently die.
  global.addEventListener('error', function (e) {
    try {
      var t = document.getElementById('term');
      if (t) t.textContent += '\n[JS ERROR] ' + (e.message || e.error) + '\n';
    } catch (_) {}
  });
  global.addEventListener('unhandledrejection', function (e) {
    try {
      var t = document.getElementById('term');
      if (t) t.textContent += '\n[ASYNC ERROR] ' + (e.reason && e.reason.message || e.reason) + '\n';
    } catch (_) {}
  });
})(window);
