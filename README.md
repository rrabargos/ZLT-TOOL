# ZLT Tool

A modern, standalone web application for configuring ZLT modems using the browser-native **Web Serial API**. No installation, command line setups, or login credentials required.

## 🚀 Features

- **No Installation Required:** Run it directly from your web browser.
- **AT Command Console:** Real-time log showing command transactions with color-coded success/error outputs.
- **Full Configuration Support:**
  - Raw AT Command execution.
  - Network Preference setting (Automatic, 3G, LTE, 5G, etc.).
  - IMEI Changer.
  - Band Locking (LTE, 5G NSA, 5G SA).
  - Cell Locking (LTE & 5G).

## 📋 Requirements

1. **Web Browser:** A Chromium-based browser supporting the Web Serial API (e.g., Google Chrome, Microsoft Edge, Opera).
2. **USB Driver:** You must have the SIMCom USB serial driver installed on your machine so the system exposes the modem as a COM port.

## 🛠️ Quick Start

### 1. Driver Installation
- Download `driver.zip` from this repository.
- Extract the archive.
- Open the folder matching your Operating System (e.g., `Windows10`).
- Right-click `InstallDrivers.bat` and select **Run as Administrator**.

### 2. Connect & Use
- Open the application (either locally by opening `index.html` or through the GitHub Pages link).
- Connect your ZLT modem to the computer via USB.
- Click the **Connect** button at the top right of the page.
- Choose your modem's COM port from the browser permission prompt.

---

## 🌐 Deployment to GitHub Pages

To host this repository on GitHub Pages:
1. Push this repository to your GitHub account.
2. Navigate to **Settings** -> **Pages**.
3. Under **Build and deployment**, set the Source to **Deploy from a branch**.
4. Select the branch (e.g., `main`) and root folder `/`.
5. Click **Save**.

The tool will be served over HTTPS, which is a security requirement for the Web Serial API to function.

---

## ⚖️ License & Credits

- Created in the Philippines.
- **Developer:** Rigor Abargos
- Distributed under the MIT License.
