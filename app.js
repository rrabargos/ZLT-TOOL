
let port = null;
let reader = null;
let writer = null;
let readableStreamClosed = null;
let writableStreamClosed = null;
let isConnected = false;

// ── Serial Console Logging ──────────────────────────────

function logToConsole(message, type = 'info') {
  const output = document.getElementById('serialOutput');
  const line = document.createElement('div');
  const timestamp = new Date().toLocaleTimeString('en-GB', { hour12: false });
  line.className = `cmd-${type}`;
  line.textContent = `[${timestamp}] ${message}`;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function clearConsole() {
  document.getElementById('serialOutput').innerHTML = '';
}

// ── Toast Notifications ─────────────────────────────────

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ── Connection Management ───────────────────────────────

function updateConnectionUI(connected) {
  isConnected = connected;
  const statusEl = document.getElementById('connectionStatus');
  const statusText = document.getElementById('statusText');
  const connectBtn = document.getElementById('connectBtn');
  const disconnectBtn = document.getElementById('disconnectBtn');

  if (connected) {
    statusEl.classList.add('connected');
    statusText.textContent = 'Connected';
    connectBtn.disabled = true;
    disconnectBtn.disabled = false;
  } else {
    statusEl.classList.remove('connected');
    statusText.textContent = 'Disconnected';
    connectBtn.disabled = false;
    disconnectBtn.disabled = true;
  }
}

async function connectDevice() {
  if (!('serial' in navigator)) {
    showToast('Web Serial API not supported. Use Chrome or Edge.', 'error');
    logToConsole('Web Serial API not supported in this browser.', 'error');
    return;
  }

  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200 });

    const textDecoder = new TextDecoderStream();
    readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
    reader = textDecoder.readable.getReader();

    const textEncoder = new TextEncoderStream();
    writableStreamClosed = textEncoder.readable.pipeTo(port.writable);
    writer = textEncoder.writable.getWriter();

    updateConnectionUI(true);
    showToast('Device connected successfully.', 'success');
    logToConsole('Serial port opened at 115200 baud.', 'ok');

    // Listen for disconnect
    port.addEventListener('disconnect', () => {
      handleDisconnect();
      showToast('Device disconnected.', 'error');
      logToConsole('Device was disconnected.', 'error');
    });
  } catch (err) {
    if (err.name === 'NotFoundError') {
      // User cancelled the port picker
      return;
    }
    showToast('Failed to connect: ' + err.message, 'error');
    logToConsole('Connection failed: ' + err.message, 'error');
    console.error(err);
  }
}

async function disconnectDevice() {
  await handleDisconnect();
  showToast('Disconnected from device.', 'info');
  logToConsole('Serial port closed.', 'info');
}

async function handleDisconnect() {
  try {
    if (reader) {
      await reader.cancel();
      await readableStreamClosed.catch(() => { });
      reader = null;
    }
    if (writer) {
      await writer.close();
      await writableStreamClosed.catch(() => { });
      writer = null;
    }
    if (port) {
      await port.close().catch(() => { });
      port = null;
    }
  } catch (e) {
    console.error('Disconnect error:', e);
  }
  updateConnectionUI(false);
}

// ── AT Command Engine ───────────────────────────────────

async function sendATCommand(command, timeoutMs = 5000) {
  logToConsole('>> ' + command, 'sent');

  if (!isConnected || !writer || !reader) {
    showToast('Device not connected.', 'error');
    logToConsole('Cannot send — no device connected.', 'error');
    throw new Error('Not connected');
  }

  // Send the command
  await writer.write(command + '\r\n');

  // Read the response
  let response = '';
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const { value, done } = await Promise.race([
      reader.read(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout')), Math.max(100, deadline - Date.now()))
      )
    ]).catch(err => {
      if (err.message === 'Timeout') return { value: '', done: false };
      throw err;
    });

    if (done) break;
    if (value) response += value;

    // Check if we got a final response
    if (response.includes('OK') || response.includes('ERROR')) {
      break;
    }
  }

  // Log each line of the response
  const lines = response.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  for (const line of lines) {
    if (line === 'OK') {
      logToConsole('<< ' + line, 'ok');
    } else if (line.includes('ERROR')) {
      logToConsole('<< ' + line, 'error');
    } else {
      logToConsole('<< ' + line, 'info');
    }
  }

  return response;
}

function checkResponse(result) {
  const lines = result.split('\n');
  const lastLine = lines.map(l => l.trim()).filter(l => l.length > 0).pop() || '';
  return lastLine === 'OK';
}

// ── Feature Handlers ────────────────────────────────────

async function sendCommand() {
  const cmd = document.getElementById('zltCommandText').value.trim();
  if (!cmd) return;

  try {
    const result = await sendATCommand(cmd);
    showToast('Command sent.', 'info');
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

function quickCommand(cmd) {
  document.getElementById('zltCommandText').value = cmd;
  sendCommand();
}

function showCommandsHelp() {
  logToConsole('── Supported AT Commands List ──', 'info');
  logToConsole('ATI                - Device Model & Firmware Info', 'info');
  logToConsole('AT+CSQ             - Signal Quality / RSSI', 'info');
  logToConsole('AT+COPS?           - Query Network Operator', 'info');
  logToConsole('AT+CNMP=<mode>     - Set Network Preference (2:Auto, 14:3G, 38:LTE, 71:5G)', 'info');
  logToConsole('AT+SIMEI=<imei>    - Change 15-digit IMEI', 'info');
  logToConsole('AT+CSYSSEL="..."   - Band Locking (LTE / 5G NSA / 5G SA)', 'info');
  logToConsole('AT+CCELLCFG=...    - LTE Cell Locking (PCI, EARFCN)', 'info');
  logToConsole('AT+C5GCELLCFG=...  - 5G Cell Locking', 'info');
}

// ── IMEI Generator ──────────────────────────────────────

function luhnCheckDigit(digits) {
  // digits = string of 14 digits, returns the 15th check digit
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = parseInt(digits[i], 10);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return ((10 - (sum % 10)) % 10).toString();
}

function generateImei() {
  const presetSelect = document.getElementById('imeiPreset');
  const imeiInput = document.getElementById('imeiValue');
  let presetValue = presetSelect.value;
  let presetName = '';

  if (presetValue) {
    presetName = presetSelect.selectedOptions[0].text;
  } else if (imeiInput.value.trim().length >= 8) {
    const rawDigits = imeiInput.value.trim().replace(/\D/g, '');
    if (rawDigits.length >= 8) {
      presetValue = rawDigits.substring(0, 8);
      presetName = 'Custom TAC (' + presetValue.substring(0, 8) + ')';
    }
  }

  if (!presetValue) {
    // Pick a random preset if user clicked generate without selecting
    const availableOptions = Array.from(presetSelect.options).filter(opt => opt.value);
    if (availableOptions.length > 0) {
      const randomOpt = availableOptions[Math.floor(Math.random() * availableOptions.length)];
      presetSelect.value = randomOpt.value;
      presetValue = randomOpt.value;
      presetName = randomOpt.text;
    }
  }

  if (!presetValue) {
    showToast('Select a device preset first.', 'error');
    return;
  }

  // Take the first 8 digits (TAC) from the base IMEI
  const tac = presetValue.substring(0, 8);

  // Generate 6 random serial digits
  let serial = '';
  for (let i = 0; i < 6; i++) {
    serial += Math.floor(Math.random() * 10).toString();
  }

  // Calculate Luhn check digit
  const partial = tac + serial; // 14 digits
  const checkDigit = luhnCheckDigit(partial);
  const imei = partial + checkDigit;

  imeiInput.value = imei;
  showToast('Generated IMEI: ' + imei, 'success');
  logToConsole('Generated IMEI: ' + imei + ' (from ' + presetName + ' preset)', 'info');
}

// ── IMEI Changer ────────────────────────────────────────

async function saveImei() {
  const imeiValue = document.getElementById('imeiValue').value.trim();
  if (imeiValue.length !== 15) {
    showToast('Invalid IMEI length. Must be 15 digits.', 'error');
    return;
  }

  try {
    const result = await sendATCommand('AT+SIMEI=' + imeiValue);
    if (checkResponse(result)) {
      showToast('IMEI changed successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

async function saveNetworkPreference() {
  const netPref = document.getElementById('netPref').value;

  try {
    const result = await sendATCommand('AT+CNMP=' + netPref);
    if (checkResponse(result)) {
      showToast('Saved network preference successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

// ── Band Locking ────────────────────────────────────────

async function setLTEBands() {
  const checked = document.querySelectorAll('[id^="LTE_B"]:checked');
  const bands = Array.from(checked).map(cb => cb.value).join(':');
  if (!bands) { showToast('No LTE bands selected.', 'error'); return; }

  try {
    const result = await sendATCommand('AT+CSYSSEL="lte_band",' + bands);
    if (checkResponse(result)) {
      showToast('Saved LTE bands successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

function resetLTEBands() {
  const boxes = document.querySelectorAll('[id^="LTE_B"]');
  boxes.forEach(cb => { if (!cb.checked) cb.click(); });
  setLTEBands();
}

async function set5GNSABands() {
  const checked = document.querySelectorAll('[id^="NSA_N"]:checked');
  const bands = Array.from(checked).map(cb => cb.value).join(':');
  if (!bands) { showToast('No 5G NSA bands selected.', 'error'); return; }

  try {
    const result = await sendATCommand('AT+CSYSSEL="nsa_nr5g_band",' + bands);
    if (checkResponse(result)) {
      showToast('Saved 5G NSA bands successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

function reset5GNSABands() {
  const boxes = document.querySelectorAll('[id^="NSA_N"]');
  boxes.forEach(cb => { if (!cb.checked) cb.click(); });
  set5GNSABands();
}

async function set5GSABands() {
  const checked = document.querySelectorAll('[id^="SA_N"]:checked');
  const bands = Array.from(checked).map(cb => cb.value).join(':');
  if (!bands) { showToast('No 5G SA bands selected.', 'error'); return; }

  try {
    const result = await sendATCommand('AT+CSYSSEL="sa_nr5g_band",' + bands);
    if (checkResponse(result)) {
      showToast('Saved 5G SA bands successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

function reset5GSABands() {
  const boxes = document.querySelectorAll('[id^="SA_N"]');
  boxes.forEach(cb => { if (!cb.checked) cb.click(); });
  set5GSABands();
}

// ── Cell Locking ────────────────────────────────────────

async function setLTELock() {
  const earfcn = document.getElementById('LTEEarfcn').value;
  const pci = document.getElementById('LTEPci').value;
  if (!earfcn || !pci) { showToast('Fill in both EARFCN and PCI.', 'error'); return; }

  try {
    const result = await sendATCommand('AT+CCELLCFG=1,' + pci + ',' + earfcn);
    if (checkResponse(result)) {
      showToast('Saved LTE cell lock successfully.', 'success');
      document.getElementById('LTEEarfcn').value = '';
      document.getElementById('LTEPci').value = '';
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

async function clearLTELock() {
  try {
    const result = await sendATCommand('AT+CCELLCFG=0');
    if (checkResponse(result)) {
      showToast('Cleared LTE cell lock successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

async function set5GLock() {
  const pci = document.getElementById('fiveGPci').value;
  const earfcn = document.getElementById('fiveGEarfcn').value;
  const band = document.getElementById('fiveGBand').value;
  const scs = document.getElementById('fiveGScs').value;
  if (!pci || !earfcn || !band) { showToast('Fill in PCI, EARFCN, and Band.', 'error'); return; }

  try {
    const cmd = 'AT+C5GCELLCFG="pci",' + pci + ',' + earfcn + ',' + scs + ',' + band;
    const result = await sendATCommand(cmd);
    if (checkResponse(result)) {
      showToast('Saved 5G cell lock successfully.', 'success');
      document.getElementById('fiveGPci').value = '';
      document.getElementById('fiveGEarfcn').value = '';
      document.getElementById('fiveGBand').value = '';
      document.getElementById('fiveGScs').value = '0';
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

async function clear5GLock() {
  try {
    const result = await sendATCommand('AT+C5GCELLCFG="unlock"');
    if (checkResponse(result)) {
      showToast('Cleared 5G cell lock successfully.', 'success');
    } else {
      showToast('Unexpected response.', 'error');
    }
  } catch (err) {
    showToast('Failed to reach the device.', 'error');
  }
}

// ── Tab Switching ───────────────────────────────────────

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById(tabId).classList.add('active');
  document.getElementById(tabId + 'Toggle').classList.add('active');
}

// ── Driver Notice ───────────────────────────────────────

function dismissNotice() {
  document.getElementById('driverNotice').classList.add('hidden');
  localStorage.setItem('zlt-driver-notice-dismissed', '1');
}

if (localStorage.getItem('zlt-driver-notice-dismissed') === '1') {
  document.getElementById('driverNotice').classList.add('hidden');
}

// ── Init ────────────────────────────────────────────────

logToConsole('ZLT Tool ready. Click "Connect" to select a serial port.', 'info');
logToConsole('Tip: Click "Commands List" above or any Quick Command chip to view and run AT commands.', 'info');
