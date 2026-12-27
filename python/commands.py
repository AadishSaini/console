import ctypes
from datetime import datetime
import subprocess
import platform
import ctypes

if platform.system() == "Windows":
    from mediaControl import volumeControl

elif platform.system() == "Linux":
    from mediaControlsLinux import volumeControl

class commands:
    def __init__(self, db):
        self.db = db
        
        self.vc = None

    def routeCommand(self, action, id):
        self.action = action
        self.id = id
        if self.action == "lock":
            self.lock()
        elif self.action == "shutdown":
            self.shutdown()
        elif self.action[-1] == 'V':
            self.volumeControl(action, id)
        elif self.action == "loadAudioDevices":
            self.loadAudioDevices()
        elif "setAudioDevice:" in self.action:
            self.changeAudioDevice(self.action.split("setAudioDevice:")[1])
        else:
            print(f"Unknown command action: {self.action}")

    def lock(self):
        print("Locking the computer...")

        if platform.system() == "Windows":
            ctypes.windll.user32.LockWorkStation()

        elif platform.system() == "Linux":
            subprocess.run(
                ["loginctl", "lock-session"],
                check=True
            )

        self.db.reference(
            f"computer/commands/{self.id}/status"
        ).set("completed")

        self.db.reference(
            f"computer/commands/{self.id}"
        ).delete()

    def shutdown(self):
        print("Shutting down the computer...")
        self.db.reference(f'computer/commands/{self.id}/status').set("completed")
        self.db.reference(
            f'computer/commands/{self.id}'
        ).delete()
        subprocess.run(["shutdown", "/s", "/t", "0"])

    def volumeControl(self, action, id):
        if self.vc is None:
            self.vc = volumeControl()
            
        if action == "incV":
            self.vc.increase_volume()
            print("V inc")
        elif action == "decV":
            self.vc.decrease_volume()
            print("V dec")
        elif action == "mV":
            self.vc.mute()
            print("V mute")
        elif action == 'uV':
            self.vc.unmute()
            print("V unmute")
        self.db.reference(f'computer/commands/{self.id}/status').set("completed")
        self.db.reference(
            f'computer/commands/{self.id}'
        ).delete()

    def loadAudioDevices(self):
        if self.vc is None:
            self.vc = volumeControl()

        devices = self.vc.listDevices()
        audioDevicesRef = self.db.reference(f'computer/audioDevices')
        audioDevicesRef.set({dev.FriendlyName: dev.id for dev in devices})

        audioDevicesRefreshTimestampRef = self.db.reference(f'computer/audioDevices/lastRefreshTimestamp')
        audioDevicesRefreshTimestampRef.set(datetime.now().strftime("%Y-%m-%d %H:%M:%S"))


        self.db.reference(f'computer/commands/{self.id}/status').set("completed")
        self.db.reference(
            f'computer/commands/{self.id}'
        ).delete()

    def changeAudioDevice(self, deviceId):
        if self.vc is None:
            self.vc = volumeControl()

        self.vc.changeOutputDevice(deviceId)    
        print(f"Changed audio output device to: {deviceId}")
        self.db.reference(f'computer/commands/{self.id}/status').set("completed")
        self.db.reference(
            f'computer/commands/{self.id}'
        ).delete()
