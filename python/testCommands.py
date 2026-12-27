from mediaControl import volumeControl

v = volumeControl()
running = True
while running:
    i = input()

    if (i == 'i'):
        x = v.increase_volume()
    if (i == 'd'):
        x = v.decrease_volume()
    if (i == 'q'):
        running = False
    if (i == 'm'):
        v.mute()
    if (i =='u'):
        v.unmute()
    if (i == 'c'):
        v.changeOutputDevice()