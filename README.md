# console.

**Your environment, programmable.**

Console is a modular home automation and remote computer control system that brings your physical room and digital workspace into a single web-based control panel. It connects a Windows desktop agent and an ESP8266 microcontroller through Firebase, allowing authenticated users to control their environment remotely without exposing a traditional inbound server on the home network.

![Status: Prototype](https://img.shields.io/badge/status-prototype-orange)
![Python](https://img.shields.io/badge/desktop-Python-3776AB?logo=python&logoColor=white)
![ESP8266](https://img.shields.io/badge/hardware-ESP8266-E7352C)
![Firebase](https://img.shields.io/badge/backend-Firebase-FFCA28?logo=firebase&logoColor=black)
![JavaScript](https://img.shields.io/badge/frontend-JavaScript-F7DF1E?logo=javascript&logoColor=black)

> Console is an experimental project, not a production-ready home security or electrical control system.

## Features

### Desktop control

- Remotely lock a Windows computer or request a shutdown.
- Increase and decrease system volume, mute and unmute audio.
- Discover available Windows audio devices and request an output-device change.
- Monitor the desktop agent's connectivity and last-seen timestamp.
- Process remote commands asynchronously through a thread-safe queue.

### Room automation

- Connect an ESP8266 to Firebase over Wi-Fi using its REST API.
- Control four active-low relay outputs from the web dashboard.
- Turn all configured room relays on or off with a single action.
- Poll the remote relay state and refresh Firebase authentication tokens automatically.

### Dashboard and backend

- Email/password authentication and sign-out.
- Browser-based control panel built with HTML, CSS and vanilla JavaScript.
- Database-backed command lifecycle and device-state synchronization.
- Firebase Hosting configuration for remote dashboard access.

## Architecture

```mermaid
flowchart TB
    U["Authenticated user"] --> W["Web dashboard"]
    W <-->|"Firebase Authentication"| A["Identity service"]
    W <-->|"Read status / write commands and relay states"| F[("Firebase Realtime Database")]
    F <-->|"Poll commands / report status"| P["Python desktop agent"]
    F -->|"Poll desired relay states"| E["ESP8266"]
    E <-->|"Sign-in and token refresh"| A
    P --> Q["Thread-safe command queue"]
    Q --> C["Windows command handler"]
    C --> PC["OS and audio controls"]
    E --> R["Four-channel relay module"]
```

The database is a shared coordination layer. The dashboard writes a desired action or relay state, and the appropriate device independently retrieves and processes it. The desktop agent uses a privileged Firebase Admin connection; the dashboard and microcontroller use client authentication.

### How a desktop command works

```mermaid
sequenceDiagram
    participant W as Web dashboard
    participant F as Firebase RTDB
    participant A as Desktop agent
    participant O as Windows OS
    W->>F: Push command with action and issuedAt
    F-->>A: Poll pending command
    A->>A: Deduplicate and enqueue, ordered by timestamp
    A->>F: Set status to inqueue
    A->>F: Set status to processing
    A->>O: Dispatch supported action
    alt Successful handler
        A->>F: Mark completed and remove command
    else Exception
        A->>F: Report failed
    end
```

The lock and shutdown handlers acknowledge and remove their commands before invoking the OS operation. Completion therefore indicates dispatch or handler success, not a guaranteed independently verified physical result.

The desktop agent runs three worker threads:

| Worker | Responsibility | Current interval |
| --- | --- | --- |
| Command retrieval | Fetch eligible commands, deduplicate and sort by timestamp | 1 second |
| Command processing | Dispatch queued actions and update command status | 200 ms between loop iterations |
| Heartbeat | Publish online state and last-seen time | 30 seconds |

The dashboard considers a heartbeat recent when it is less than 60 seconds old. This currently depends on synchronized local clocks.

### Command vocabulary

| Action | Purpose |
| --- | --- |
| `lock` | Lock workstation |
| `shutdown` | Request immediate Windows shutdown |
| `incV` / `decV` | Increase or decrease volume |
| `mV` / `uV` | Mute or unmute |
| `loadAudioDevices` | Publish available audio devices |
| `setAudioDevice:<deviceId>` | Request an output-device change |

The interface uses Firebase-generated push IDs for new commands. The agent processes eligible records in timestamp order; its in-memory active-ID set reduces duplicate work within one running process.

## Repository structure

```text
console/
├── console/
│   ├── console.ino          # ESP8266 firmware
│   └── secrets.h            # Local configuration (ignored)
├── public/
│   ├── index.html           # Hosting entry point
│   ├── first.html           # Main control dashboard
│   ├── first.css            # Dashboard styles
│   ├── first.js             # Authentication and control logic
│   ├── second.html          # Secondary page / work in progress
│   └── firebaseInit.js      # Local Firebase initialization (ignored)
├── python/
│   ├── test.py              # Desktop agent and worker threads
│   ├── commands.py          # Command routing and execution
│   ├── mediaControl.py      # Windows audio integration
│   ├── testCommands.py      # Development test script
│   └── threadTest.py        # Threading experiment
├── .env/                    # Private configuration (ignored)
├── firebase.json            # Firebase Hosting configuration
├── .gitignore
└── README.md
```

The original prototype also contains earlier frontend files at the repository root. The current hosted dashboard lives in `public/`.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Web dashboard | HTML5, CSS, vanilla JavaScript, Firebase Web SDK |
| Backend | Firebase Realtime Database, Firebase Authentication |
| Hosting | Firebase Hosting |
| Desktop agent | Python, Firebase Admin SDK, threading |
| Windows integration | ctypes, subprocess, Pycaw, COM / comtypes |
| Embedded system | ESP8266, Arduino framework, ArduinoJson, HTTPS REST |

## Getting started

### Prerequisites

- A Firebase project with Realtime Database and Authentication configured.
- A Windows computer for the desktop agent and audio controls.
- Python 3 with pip.
- Node.js/npm and the Firebase CLI if deploying the dashboard.
- An ESP8266 development board, Arduino IDE or compatible build environment, and a supported relay module for the optional room-control subsystem.

### 1. Clone the project

```bash
git clone https://github.com/AadishSaini/console.git
cd console
```

Use your repository's actual clone URL if it differs.

### 2. Configure Firebase

Create your own Firebase project, register a web app, and create a Realtime Database. Enable email/password sign-in and create an authorized dashboard account. The current firmware uses anonymous authentication; enabling it for a prototype does **not** mean anonymous users should be trusted with access to the entire database.

Before connecting any real device, configure restrictive database rules for approved identities and validate the permissions of the dashboard and firmware separately. Never use publicly writable database rules. The service account used by the desktop agent must remain private.

The following paths are used by the current implementation:

```text
computer/
  commands/
    <push-id>/
      action
      issuedAt
      status
  status/
    lastSeen
    status
  audioDevices/
room/
  devices/
    relay1
    relay2
    relay3
    relay4
testBoolean
```

For initial testing, create `room/devices` with four boolean values, all set to `false`, and optionally initialize `testBoolean` to `false`. Let the agent and dashboard populate their own status and command records.

### 3. Configure the desktop agent

On the Windows computer, install the Python dependencies:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install firebase-admin pycaw comtypes pyautogui
```

Create a local directory called `.env` at the repository root. Generate a Firebase service account key, store it in that directory as `service-account.json` (or use its existing filename), and add a `config.json` with the following structure:

```json
{
    "credentialFile": "service-account.json",
    "databaseURL": "https://YOUR_DATABASE_HOST/"
}
```

Replace the values with your own configuration. The `credentialFile` path is resolved relative to `.env/`; the private key itself must never be committed. If adapting an earlier local configuration, make sure the JSON uses `credentialFile`, not `credentialPath`.

Start the agent from the repository root:

```powershell
.\.venv\Scripts\python.exe python/test.py
```

The agent will initialize Firebase, begin polling the command queue, and publish a periodic heartbeat. Press Ctrl+C to request a graceful shutdown of the agent.

### 4. Configure the web dashboard

Create `public/firebaseInit.js` locally (this file is intentionally ignored). Copy the Web SDK configuration generated by your Firebase project into the `firebaseConfig` object below.

```javascript
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
    getDatabase, ref, set, get, onValue, update, remove, push
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js";
import {
    getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_AUTH_DOMAIN",
    databaseURL: "YOUR_DATABASE_URL",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_STORAGE_BUCKET",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

export {
    app, db, auth, push, ref, set, get, onValue, update, remove,
    signInWithEmailAndPassword, onAuthStateChanged, signOut
};
```

This example follows the SDK imports in the current source; if those CDN URLs are unavailable, use a supported Web SDK release consistently across all three imports.

Serve the frontend locally rather than opening the HTML directly:

```bash
python -m http.server 8000 --directory public
```

Visit `http://localhost:8000/first.html` and sign in with the dashboard account you configured.

To deploy to Firebase Hosting, install the Firebase CLI, authenticate, select **your own** project, and deploy only after testing authentication and access rules:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting
```

The local `public/firebaseInit.js` must be present when deploying. The static client configuration will be visible to browsers; security depends on authentication and database rules rather than hiding it.

### 5. Configure the ESP8266 (optional)

Open `console/console.ino` in the Arduino IDE, install the ESP8266 board support and ArduinoJson library, and create a local `console/secrets.h`:

```cpp
#pragma once

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* API_KEY = "YOUR_FIREBASE_API_KEY";
const char* DATABASE_URL = "YOUR_DATABASE_URL";
```

The firmware appends database paths to `DATABASE_URL`; omit the trailing slash here.

The current relay mapping is:

| Relay | ESP8266 pin |
| --- | --- |
| 1 | D1 |
| 2 | D2 |
| 3 | D5 |
| 4 | D6 |

The firmware assumes an active-low relay module, initializes outputs to the off state, polls Firebase approximately every 1.5 seconds, and attempts token refresh every 50 minutes.

Test with low-voltage loads or indicator LEDs first. Mains-powered equipment requires a suitably rated, enclosed installation by a qualified person. Before deploying beyond isolated prototyping, replace disabled TLS verification with proper certificate validation and replace broad anonymous access with restricted device identities.

## Security and limitations

Console is being developed as a personal automation prototype. Do not connect it to critical or unattended equipment without independent safety measures and review.

- Keep `.env/`, the Firebase Admin service-account JSON and `console/secrets.h` out of Git and public archives.
- Firebase Web SDK configuration identifies a project; it is not a substitute for authorization.
- Restrict desktop command writes and relay-state access to explicitly approved identities. Give firmware only the permissions it needs.
- The current ESP8266 firmware uses anonymous authentication and disables TLS certificate verification; these are unresolved prototype limitations.
- The desktop agent is Windows-specific in its current form. Linux power, lock and audio support would require separate implementations.
- The current queue is in-memory and uses polling; it does not guarantee exactly-once execution, durable recovery or safe operation with multiple agents. Processing records may remain stranded if the agent crashes.
- Relay state represents a requested setting, not independent confirmation that a physical load switched.
- No formal security audit, end-to-end test suite or hardware certification has been established.

For more detail, consult [Firebase security rules](https://firebase.google.com/docs/database/security), [Firebase API key guidance](https://firebase.google.com/docs/projects/api-keys) and [Firebase Admin SDK configuration](https://firebase.google.com/docs/admin/setup).

## Roadmap

These are possible future improvements, not currently implemented features.

- [ ] Per-device identities and permission-scoped database paths.
- [ ] Verified TLS certificates and secure credential provisioning.
- [ ] Cross-platform desktop agent for Linux and Windows.
- [ ] Reliable command acknowledgements, expiry, retries and crash recovery.
- [ ] Individual relay controls with reported device state and connectivity.
- [ ] Automation schedules, scenes and sensor-triggered routines.
- [ ] Installable dashboard / PWA and mobile companion.
- [ ] Local-network operation and optional self-hosted backend.
- [ ] Structured logs, automated tests and deployment documentation.

## Contributing

Feedback, bug reports and improvements are welcome. Keep changes focused, document configuration requirements, and do not include private Firebase credentials, Wi-Fi passwords, device tokens or personal deployment identifiers in commits or issue reports.

If submitting firmware or automation changes, describe the hardware and software environment used for testing.

## License

A license has not yet been specified. See the repository for any license added by the maintainer.

---

Built by **Aadish Saini**.

Console is an ongoing exploration of distributed control, embedded systems and software that makes the spaces we live in programmable.
