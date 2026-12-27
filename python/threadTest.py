import threading
import time

def runningSet():
    global running 
    running=True
    while(running):
        inp = input("Enter a number to square (or 'exit' to stop): ")
        if inp.lower() == 'e':
            running = False
            break

def cube(n):
    while(running):
        print(f"Cube: {n * n * n}")
        time.sleep(1)

t1 = threading.Thread(target=runningSet)
t2 = threading.Thread(target=cube, args=(3,))

t1.start()
t2.start()
t1.join()
t2.join()

