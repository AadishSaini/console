import { db, ref, set, get } from "./firebaseInit.js";

const computerStatusH = document.getElementById("statusH");
const refreshButton = document.getElementById("refreshButton");
const changeTestBooleanButton = document.getElementById("changeTestBooleanButton");
const lastOnlineH = document.getElementById("lastOnlineH");

const command1Button = document.getElementById("command1-button");
const command2Button = document.getElementById("command2-button");

const lastOnlineRef = ref(db, "/computer/status/lastSeen");
const onlineStatusRef = ref(db, "/computer/status/status");
const testBooleanRef = ref(db, "/testBoolean");
const commandsRef = ref(db, "/computer/commands");

async function getNextCommandNumber() {
    const snapshot = await get(commandsRef);
    const commands = snapshot.val() || {};

    let maxId = 0;

    for (const id of Object.keys(commands)) {
        const match = id.match(/^command_(\d+)$/);

        if (match) {
            maxId = Math.max(maxId, Number(match[1]));
        }
    }

    return maxId + 1;
}

let i = await getNextCommandNumber();

async function refreshButtonPressed() {
    computerStatusH.setAttribute("style", "color: black;");
    computerStatusH.innerText = "Refreshing...";
    
    try {
        const [lastOnlineSnapshot, onlineStatusSnapshot] = await Promise.all([
            get(lastOnlineRef),
            get(onlineStatusRef)
        ]);

        if (onlineStatusSnapshot.exists()) {
            if (onlineStatusSnapshot.val() === true) {
                computerStatusH.setAttribute("style", "color: green;");
                computerStatusH.innerText = "Connected!";

                lastOnlineH.innerText = "Last online: " + lastOnlineSnapshot.val();
            } else if (onlineStatusSnapshot.val() === false) {
                computerStatusH.setAttribute("style", "color: red;");
                computerStatusH.innerText = "Disconnected!";
            }
        } else {
            computerStatusH.innerText = "No status found";
        }

    } catch (error) {
        console.error(error);
        computerStatusH.innerText = "Connection error!";
    }
}

async function changeTestBooleanButtonPressed() {
    try {
        const snapshot = await get(testBooleanRef);
        const currentBoolean = snapshot.val();
        await set(testBooleanRef, !currentBoolean);
        if (snapshot.val() !== currentBoolean) {
            console.log("Test boolean changed successfully");
        }
    } catch (error) {
        console.error(error);
    }
}
async function publishCommand(action) {
    try {
        await set(ref(db, "/computer/commands/command_"+i), {
            "issuedAt": new Date().toISOString(),
            "status": "pending",
            "action": action
        }) .then(() => {
        console.log("Data saved successfully!");
        i++;
    })
    .catch((error) => {
        console.error("Error writing data: ", error);
    });
    } catch (error) {
        console.error(error);
    }
}
async function command1ButtonPressed() {
    await publishCommand("lock");
}

async function command2ButtonPressed() {
    await publishCommand("shutdown");
}

refreshButton.addEventListener("click", refreshButtonPressed);
changeTestBooleanButton.addEventListener("click", changeTestBooleanButtonPressed);
command1Button.addEventListener("click", command1ButtonPressed);
command2Button.addEventListener("click", command2ButtonPressed);