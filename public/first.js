alert("ROOM.OS JavaScript v11 loaded!");
console.log("console JavaScript v11 loaded!");

import {
    db, auth, ref, set, get, update,
    signInWithEmailAndPassword,
    onAuthStateChanged, push,
    signOut
} from "./firebaseInit.js";

const loginSection = document.getElementById("loginSection");
const dashboard = document.getElementById("dashboard");
const loginButton = document.getElementById("loginButton");
const logoutButton = document.getElementById("logoutButton");
const loginError = document.getElementById("loginError");

const computerStatusH = document.getElementById("statusH");
const refreshButton = document.getElementById("refreshButton");
const changeTestBooleanButton = document.getElementById("changeTestBooleanButton");
const lastOnlineH = document.getElementById("lastOnlineH");
const firebaseStatusH = document.getElementById("firebaseStatusH");

const command1Button = document.getElementById("command1-button");
const command2Button = document.getElementById("command2-button");

const turnOnLightsButton = document.getElementById("turnOnLightsButton");
const turnOffLightsButton = document.getElementById("turnOffLightsButton");

const volumeIncreaseButton = document.getElementById("volumeIncreaseButton");
const volumeDecreaseButton = document.getElementById("volumeDecreaseButton");
const muteButton = document.getElementById("muteButton");
const unmuteButton = document.getElementById("unmuteButton");
const audioDevicesSelect = document.getElementById("audioDevicesSelect");

const loadAudioDevicesButton = document.getElementById("loadAudioDevicesButton");

const lastOnlineRef = ref(db, "/computer/status/lastSeen");
const onlineStatusRef = ref(db, "/computer/status/status");
const testBooleanRef = ref(db, "/testBoolean");
const commandsRef = ref(db, "/computer/commands");

const device1ref = ref(db, "/room/devices/relay1");
const device2ref = ref(db, "/room/devices/relay2");
const device3ref = ref(db, "/room/devices/relay3");
const device4ref = ref(db, "/room/devices/relay4");

let authenticated = false;

onAuthStateChanged(auth, async (user) => {
    authenticated = !!user;

    loginSection.hidden = authenticated;
    dashboard.hidden = !authenticated;

    if (authenticated) {
        alert("hello")
        await checkFirebaseConnectivity();
        await refreshButtonPressed();
    }
});

loginButton.addEventListener("click", async () => {
    loginError.textContent = "";

    try {
        await signInWithEmailAndPassword(
            auth,
            document.getElementById("emailInput").value,
            document.getElementById("passwordInput").value
        );
    } catch (error) {
        loginError.textContent = "Login failed: " + error.message;
    }
});

logoutButton.addEventListener("click", () => signOut(auth));

async function getNextCommandNumber() {
    const snapshot = await get(commandsRef);
    const commands = snapshot.val() || {};

    let maxId = 0;

    for (const id of Object.keys(commands)) {
        const match = id.match(/^command_(\d+)$/);
        if (match) maxId = Math.max(maxId, Number(match[1]));
    }

    return maxId + 1;
}

async function checkFirebaseConnectivity() {
    firebaseStatusH.textContent = "Checking...";
    firebaseStatusH.style.color = "gray";

    try {
        // Read a path your authenticated user is allowed to access.
        await get(testBooleanRef);

        firebaseStatusH.textContent = "Connected!";
        firebaseStatusH.style.color = "green";

    } catch (error) {
        console.error("Firebase connectivity error:", error);

        firebaseStatusH.textContent = "Disconnected!";
        firebaseStatusH.style.color = "red";
    }
}

async function refreshButtonPressed() {
    if (!authenticated) return;

    computerStatusH.textContent = "Checking...";
    computerStatusH.style.color = "gray";

    try {
        const snapshot = await get(lastOnlineRef);
        const lastSeen = snapshot.val();

        if (!lastSeen) {
            computerStatusH.textContent = "Never connected";
            computerStatusH.style.color = "red";
            lastOnlineH.textContent = "Last online: Unknown";
            return;
        }

        // Your Python script stores YYYY-MM-DD HH:MM:SS
        const lastSeenTime = new Date(lastSeen.replace(" ", "T"));
        const age = Date.now() - lastSeenTime.getTime();

        const online = age >= 0 && age < 60000;

        computerStatusH.textContent = online ? "Connected!" : "Disconnected!";
        computerStatusH.style.color = online ? "green" : "red";

        lastOnlineH.textContent =
            `Last online: ${lastSeen} (${Math.max(0, Math.floor(age / 1000))} seconds ago)`;

    } catch (error) {
        console.error(error);
        computerStatusH.textContent = "Connection error!";
        computerStatusH.style.color = "red";
    }
}

async function changeTestBooleanButtonPressed() {
    if (!authenticated) return;

    try {
        const snapshot = await get(testBooleanRef);
        await set(testBooleanRef, !snapshot.val());
    } catch (error) {
        console.error(error);
    }
}

async function turnOnAllLights() {
    if (!authenticated) return;

    try {
        await update(ref(db, "/room/devices"), {
            relay1: true,
            relay2: true,
            relay3: true,
            relay4: true
        });

        alert("Successfully turned ON all relays!");

    } catch (error) {
        console.error("Relay ON failed:", error);
        alert("Relay ON failed: " + error.message);
    }
}

async function turnOffAllLights() {
    if (!authenticated) return;

    try {
        await update(ref(db, "/room/devices"), {
            relay1: false,
            relay2: false,
            relay3: false,
            relay4: false
        });

        alert("Successfully turned OFF all relays!");

    } catch (error) {
        console.error("Relay OFF failed:", error);
        alert("Relay OFF failed: " + error.message);
    }
}


async function publishCommand(action) {
    if (!authenticated) return;

    try {
        const commandRef = push(commandsRef);

        await set(commandRef, {
            issuedAt: new Date().toISOString(),
            status: "pending",
            action,
            
        });

        console.log("Command saved:", action, commandRef.key);

    } catch (error) {
        console.error("Command failed:", error);
    }
    
}

async function loadAndCheckAudioDevices() {
    if (!authenticated) return;

    try {
        await publishCommand("loadAudioDevices");

        const timestampRef = ref(
            db,
            "/computer/audioDevices/lastRefreshTimestamp"
        );

        const startTime = Date.now();
        const timeout = 5000;
        const checkInterval = 500;

        let refreshed = false;

        while (Date.now() - startTime < timeout) {
            await new Promise(resolve =>
                setTimeout(resolve, checkInterval)
            );

            const snapshot = await get(timestampRef);
            const timestamp = snapshot.val();

            if (!timestamp) continue;

            const lastSeenTime = new Date(
                timestamp.replace(" ", "T")
            ).getTime();

            const age = Date.now() - lastSeenTime;

            if (age >= 0 && age < 10000) {
                refreshed = true;
                break;
            }
        }

        if (refreshed) {
            alert("Audio devices loaded successfully!");
        } else {
            alert("Failed to load audio devices. Please check the computer status.");
        }

    } catch (error) {
        console.error("Audio device refresh failed:", error);
        alert("Something went wrong while loading audio devices.");
    }

    putAudioDevicesInSelect();
}

async function putAudioDevicesInSelect() {
    if (!authenticated) return;

    try {
        const snapshot = await get(ref(db, "/computer/audioDevices"));
        const devices = snapshot.val();
        console.log("Audio devices from Firebase:", devices);
        audioDevicesSelect.innerHTML = "";
        Object.keys(devices).forEach((key) => {
            if (key === "lastRefreshTimestamp") return;
            const option = document.createElement("option");
            option.value = devices[key];
            option.textContent = key;
            audioDevicesSelect.appendChild(option);
        });

    } catch (error) {
        console.error("Failed to put audio devices in select:", error);
    }


    
}

// const fruits = ["Apple", "Banana", "Cherry", "Mango"];

// fruits.forEach((fruit) => {
//   const option = document.createElement("option");
//   option.value = fruit.toLowerCase();
//   option.textContent = fruit;
//   selectElement.appendChild(option);
// });

audioDevicesSelect.addEventListener("change", (event) => {
    console.log("Selected audio device ID:", event.target.value);
    publishCommand(`setAudioDevice:${event.target.value}`);
});



refreshButton.addEventListener("click", refreshButtonPressed);
changeTestBooleanButton.addEventListener("click", changeTestBooleanButtonPressed);
command1Button.addEventListener("click", () => publishCommand("lock"));
command2Button.addEventListener("click", () => publishCommand("shutdown"));
turnOffLightsButton.addEventListener("click", turnOffAllLights);
turnOnLightsButton.addEventListener("click", turnOnAllLights);
volumeIncreaseButton.addEventListener("click", () => publishCommand("incV"))
volumeDecreaseButton.addEventListener("click", () => publishCommand("decV"))
muteButton.addEventListener("click", () => publishCommand("mV"))
unmuteButton.addEventListener("click", () => publishCommand("uV"))
loadAudioDevicesButton.addEventListener("click", () => loadAndCheckAudioDevices())