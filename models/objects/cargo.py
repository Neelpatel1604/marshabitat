"""A cargo box of the size that fits the Starship's lift and the cargo truck. Our own design."""
from kit import *

VIEWS = [("whole", (0, 0, 1.2), (.8, 1, .4), 8.5), ("side", (0, 0, 1.2), (1, -.15, .15), 8)]
BUTTON = ("", (0, 0, 1.2), (.8, 1, .4), 8.5)


def cargo():
    container((0, 0, 0), (2.6, 4.2, 2.4), white(), 0, rust(), "code1")
