from pycaw.pycaw import AudioUtilities, EDataFlow, DEVICE_STATE
import warnings
import comtypes
warnings.filterwarnings("ignore", category=UserWarning, module="pycaw")

class volumeControl:
    def __init__(self):
        self.initDevice()

    def initDevice(self):
        self.device = AudioUtilities.GetSpeakers()
        self.volume = self.device.EndpointVolume

        self.volumeBeforeMute = self.volume.GetMasterVolumeLevelScalar()

    def increase_volume(self, step = 0.05):
        current_vol = self.volume.GetMasterVolumeLevelScalar()
        new_vol = min(1.0, current_vol+step)
        self.volume.SetMasterVolumeLevelScalar(new_vol, None)

        return new_vol

    def decrease_volume(self, step = 0.05):
        current_vol = self.volume.GetMasterVolumeLevelScalar()
        new_vol = max(0.0, current_vol-step)
        self.volume.SetMasterVolumeLevelScalar(new_vol, None)

        return new_vol    

    def mute(self):
        self.volumeBeforeMute = self.volume.GetMasterVolumeLevelScalar()
        self.volume.SetMasterVolumeLevelScalar(0.0, None)
        
    def unmute(self):
        self.volume.SetMasterVolumeLevelScalar(self.volumeBeforeMute, None)

    def listDevices(self):
        devices = AudioUtilities.GetAllDevices(data_flow=EDataFlow.eRender.value, device_state=DEVICE_STATE.ACTIVE.value)

        for i in range(0, len(devices)):
            print(f"{i+1}. {devices[i].FriendlyName}")

        return devices 
    
    def changeOutputDevice(self, id):
        # devices = self.listDevices()
        # target_device = None
        # i = input("select device idx ")


        # if isinstance(int(i), int):
        #     i = int(i)
        #     print(len(devices))
        #     if 1 <= i <= len(devices):
        #         target_device = devices[i-1]
        #         print("wow")
        # elif isinstance(i, str):
        #     for dev in devices:
        #         if (i.lower() in dev.FriendlyName.lower()):
        #             target_device = dev
        #             break
        # else:
        #     print("select appr device")
        
        AudioUtilities.SetDefaultDevice(id)
        self.initDevice()

