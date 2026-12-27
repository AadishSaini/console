import firebase_admin
from firebase_admin import credentials, db
from datetime import datetime 
import time
import threading
from commands import commands
import json
from pathlib import Path
import platform

stop_event = threading.Event()
commandsQueue = []
activeCommandIds = set()
queueLock = threading.Lock()

resolveCommand = commands(db)

def getTime():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    
def initFirebase():
    envDir = Path(__file__).resolve().parent.parent / ".env"

    with open(envDir / "config.json", "r") as file:
        config = json.load(file)

    cred = credentials.Certificate(
        str(envDir / config["credentialFile"])
    )

    app = firebase_admin.initialize_app(cred, {
        "databaseURL": config["databaseURL"]
    })

    print("Firebase Admin SDK initialized successfully.")
    return cred, app
def getCommands():
    while not stop_event.is_set():
        try:
            allCommands = db.reference('computer/commands').get() or {}

            for command_id, command in allCommands.items():

                status = command.get("status")

                if status not in ("pending", "inqueue"):
                    continue

                with queueLock:
                    if command_id in activeCommandIds:
                        continue

                    activeCommandIds.add(command_id)

                action = command.get("action")
                timestamp = command.get("issuedAt")

                if not action or not timestamp:
                    print(f"Invalid command: {command_id}")
                    with queueLock:
                        activeCommandIds.discard(command_id)
                    continue

                try:
                    commandTimestamp = datetime.fromisoformat(
                        timestamp.replace("Z", "+00:00")
                    )

                    with queueLock:
                        commandsQueue.append((
                            command_id,
                            action,
                            commandTimestamp
                        ))
                        commandsQueue.sort(key=lambda x: x[2])

                    db.reference(
                        f'computer/commands/{command_id}/status'
                    ).set("inqueue")

                    print(f"QUEUED: {command_id} -> {action}")

                except Exception:
                    with queueLock:
                        activeCommandIds.discard(command_id)
                    raise

        except Exception as e:
            print("GET COMMANDS ERROR:", repr(e))

        stop_event.wait(1)

def processCommands():
    isWindows = platform.system() == "Windows"

    if isWindows:
        import comtypes
        comtypes.CoInitialize()

        
    try:
        while not stop_event.is_set():

            command = None

            with queueLock:
                if commandsQueue:
                    command = commandsQueue.pop(0)

            if command:
                command_id, action, timestamp = command

                try:
                    print(f"Processing: {action} ({command_id})")

                    db.reference(
                        f'computer/commands/{command_id}/status'
                    ).set("processing")

                    resolveCommand.routeCommand(action, command_id)

                    print(f"COMPLETED: {command_id}")

                except Exception as e:
                    print(f"COMMAND ERROR: {command_id}: {repr(e)}")

                    db.reference(
                        f'computer/commands/{command_id}/status'
                    ).set("failed")

                finally:
                    with queueLock:
                        activeCommandIds.discard(command_id)

            stop_event.wait(0.2)

    finally:
        if isWindows:
            comtypes.CoUninitialize()

def updateFirebaseStatus():
    while not stop_event.is_set():
        currTime = getTime()
        

        lastSeenRef = db.reference('computer/status/lastSeen')
        lastSeenRef.set(currTime)
        statusRef = db.reference('computer/status/status')
        statusRef.set(True)
        print("Updated lastSeen and status in Firebase Realtime Database.")

        stop_event.wait(30)

cred, app = initFirebase()

threads = [
    threading.Thread(target=updateFirebaseStatus),
    threading.Thread(target=getCommands),
    threading.Thread(target=processCommands)
]

for thread in threads:
    thread.start()

try:    
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    statusRef = db.reference('computer/status/status')
    statusRef.set(False)
    print("KeyboardInterrupt received. Stopping threads...")
    stop_event.set()

for thread in threads:
    thread.join()

