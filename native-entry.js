// Native entry: bundle this with esbuild into an IIFE that exposes the
// plugin as window.BluetoothLePlugin for ble-adapter.js.
import { BleClient } from '@capacitor-community/bluetooth-le';

window.BluetoothLePlugin = { BleClient };
