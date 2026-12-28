# Make a widget for a Button Board display

This guide is for Claude, or any AI assistant, helping someone make a widget. It is all you need to know about the Button Board: use only the calls listed here.

A widget is one Python script. It runs on a computer the Button Board is plugged into, usually the Driver Station laptop, reads some values, and draws them on one small display tile. It only draws: button presses go to the robot by themselves, and a widget cannot read them or drive anything.

| Tile | Pixels | Text |
|---|---|---|
| `disp2` | 160 wide, 128 high | 13 letters across, 8 lines |
| `screenkey1` | 128 wide, 128 high | 10 letters across, 8 lines |

## How to help

1. If what they want is clear, write the script. If something you cannot guess is missing, ask, all at once and briefly. If you can guess sensibly (a unit, a range, a limit), guess, put it in a named constant at the top, and say so.
2. Start from the script below. Change everything above the line `the same for every widget from here down`, and add constants and helpers there. Leave what is below it alone unless the data comes from somewhere else.
3. Give back the whole script in one code block, ready to save, then the commands to try it. Never give only the changed lines. It has to include everything below the line `the same for every widget from here down`, to the last line, `pass`: without that part it runs, prints nothing and draws nothing.
4. **If you can run code, run it** with `--mock` and look at the pictures it writes. Fix what is cut off, crowded or hard to read, and run it again. If you cannot, list the box of every shape and text before you answer and check that no two meet by accident, say plainly that you have not run it, and ask them to run it with `--mock`, then paste back what it prints and its pictures. `OVERLAP` in what it prints is a mistake to fix.
5. If the robot does not publish the values yet, also give the few lines of robot code that do.

Never ask for a password or a key in the chat, and never write one in the script. Read it with `os.environ.get(...)` and tell them to set it themselves.

## The script

This one is complete: a battery gauge. It works as it is.

```python
#!/usr/bin/env python3
"""Battery voltage on a Button Board display."""
import argparse
import sys
import time

from buttonboard import Board, BoardError, MockBoard, NoBoardFound, NotConnected
from buttonboard.companion import MappingSource, NetworkTablesSource

DISPLAY = "disp2"                       # the tile to draw on: disp2 or screenkey1
HZ = 10                                 # times a second to look for new values

# The values to read: names under /SmartDashboard, or full paths starting with /
NAMES = ["Battery"]

# Made-up values, one set for each way the widget can look. None is no robot.
SAMPLES = {
    "full": {"Battery": 12.7},
    "low": {"Battery": 9.4},
    "no value": {"Battery": None},
    "no robot": None,
}


SEGMENTS = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc",
            "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g"}


def big_number(layer, x, y, text, colour, w=38, h=64, t=8):
    """`text` in seven-segment digits, each `w` wide, `h` high and `t` thick, from (x, y)."""
    start, half = x, (h + t) // 2
    for c in text:
        if c == ".":
            layer.fill(x, y + h - t, t, t, colour)
            x += 2 * t
            continue
        shapes = {"a": (x, y, w, t), "g": (x, y + half - t, w, t), "d": (x, y + h - t, w, t),
                  "f": (x, y, t, half), "b": (x + w - t, y, t, half),
                  "e": (x, y + half - t, t, h - half + t), "c": (x + w - t, y + half - t, t, h - half + t)}
        for s in SEGMENTS.get(c, ""):
            layer.fill(*shapes[s], colour)
        x += w + t
    return x - start - t


class Widget:
    def __init__(self, canvas):
        self.w, self.h = canvas.width, canvas.height
        # Layers made later are drawn on top.
        frame = canvas.layer()          # never changes, so it is drawn once, here
        self.centre(frame, 4, "BATTERY V", "#9A9A9A")
        frame.rect(8, 92, self.w - 16, 30, "#9A9A9A")
        self.bar = canvas.layer()
        self.number = canvas.layer()

    def centre(self, layer, y, text, colour):
        layer.text((self.w - 12 * len(text)) // 2, y, text, colour)

    def draw(self, values):
        """Called HZ times a second. `values` is a dict by name, or None with no robot."""
        volts = number(values, "Battery")
        self.bar.clear()
        self.number.clear()
        if volts is None:
            self.centre(self.number, 46, "NO ROBOT" if values is None else "NO VALUE", "#9A9A9A")
            return
        volts = min(99.9, max(0.0, volts))                  # what three digits can show
        colour = "red" if volts < 11 else "yellow" if volts < 12 else "green"
        full = min(1.0, max(0.0, (volts - 9) / 4))          # 9 V is empty, 13 V is full
        self.bar.fill(10, 94, round((self.w - 20) * full), 26, colour)
        text = f"{volts:.1f}"
        wide = 34 * (len(text) - 1) + 12 - 6                # the digits, the point, less the last gap
        big_number(self.number, (self.w - wide) // 2, 30, text, "white", w=28, h=50, t=6)


def number(values, name):
    """A value as a number, or None if it is missing or is not one."""
    v = (values or {}).get(name)
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v else None


# ---- the same for every widget from here down ----

def find_display(board, addr):
    for t in board.tiles():
        if t["state"] == "online" and t.get("draw") and (t["addr"] == addr if addr else t["type"] == DISPLAY):
            return t["addr"]
    raise SystemExit(f"No {DISPLAY} that can draw is connected. Check its cable and update its firmware.")


def overlaps(canvas):
    """The texts that cover another shape, or are covered by one."""
    items = [i for layer in canvas.layers for i in layer.items]
    for n, t in enumerate(items):
        if t[0] != "text":
            continue
        x0, y0, x1, y1 = t[1], t[2], t[1] + 12 * len(t[3]) - 1, t[2] + 15
        for m, o in enumerate(items):
            if o[0] == "poly":
                hit = any(x0 <= ax + (bx - ax) * k / 40 <= x1 and y0 <= ay + (by - ay) * k / 40 <= y1
                          for (ax, ay), (bx, by) in zip(o[1], o[1][1:]) for k in range(41))
            else:
                w, h = (o[3], o[4]) if o[0] == "fill" else (12 * len(o[3]), 16)
                hit = m != n and o[1] <= x1 and o[2] <= y1 and o[1] + w > x0 and o[2] + h > y0
                if o[0] == "fill" and m < n and o[5] == t[5]:       # a label on a block of its own bg colour
                    hit = hit and not (o[1] <= x0 and o[2] <= y0 and o[1] + w > x1 and o[2] + h > y1)
            if hit:
                yield f"the text {t[3]!r} at ({x0}, {y0}) overlaps a {o[0]}"


def pictures(addr=None):
    """Draw every sample to a picture, with no board."""
    for name, values in SAMPLES.items():
        with MockBoard() as board:
            at = find_display(board, addr)
            canvas = board.canvas(at)
            Widget(canvas).draw(values)
            for problem in sorted(set(overlaps(canvas))):
                print(f"OVERLAP in {name}: {problem}")
            canvas.flush()
            board.state.panel(at).save(f"widget-{name}.png")
            print(f"wrote widget-{name}.png")


def run(board, source, addr):
    at = find_display(board, addr)
    canvas = board.canvas(at)
    widget = Widget(canvas)
    # A display that was unplugged comes back blank: draw it all again.
    board.on("tile", lambda ev: canvas.forget() if ev.get("addr") == at else None)
    print(f"Drawing on the display at address {at}. Ctrl-C stops it.")
    while True:
        try:
            widget.draw(source.poll())
            canvas.flush()
        except NotConnected:
            raise
        except BoardError as e:
            canvas.forget()
            print(e, file=sys.stderr)
        time.sleep(1 / HZ)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--team", type=int, help="your team number, to find the robot")
    ap.add_argument("--server", help="the robot's address, or localhost for a simulator")
    ap.add_argument("--demo", action="store_true", help="show the samples in turn, with no robot")
    ap.add_argument("--mock", action="store_true", help="no board either: save the samples as pictures")
    ap.add_argument("--port", help="the board's serial port, if it is not found by itself")
    ap.add_argument("--addr", type=int, help="the display's address, if there is more than one")
    a = ap.parse_args()
    if a.mock:
        return pictures()
    if a.demo:
        shown = list(SAMPLES.values())
        source = MappingSource(lambda: shown[int(time.monotonic() / 3) % len(shown)])
    elif a.team or a.server:
        source = NetworkTablesSource(team=a.team, server=a.server, identity="button-board-widget")
        source.names(NAMES)
    else:
        ap.error("give --team or --server, or try --demo or --mock")
    while True:                         # the board may be unplugged and come back
        try:
            with Board.open(port=a.port) as board:
                run(board, source, a.addr)
        except (NotConnected, NoBoardFound) as e:
            print(f"No board: {e}. Trying again.", file=sys.stderr)
            time.sleep(2)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
```

## Another layout: a drawing beside a number

The gauge above suits a level. To draw a thing, give it a column of its own and put the number in the other one. On a `disp2`, the title has `y` 4 to 19, the drawing `x` 0 to 59, and the number `x` 62 to 159, all below `y` 24. Nothing crosses from one column to the other. This is a two-stage elevator, green when it is at its target. It replaces `NAMES`, `SAMPLES` and `Widget`:

```python
NAMES = ["Elevator/Height", "Elevator/Target"]
MAX_HEIGHT = 150.0                      # the top of its travel, in cm
TOLERANCE = 2.0                         # this close to the target is there

SAMPLES = {
    "bottom": {"Elevator/Height": 0.0, "Elevator/Target": 90.0},
    "moving": {"Elevator/Height": 48.0, "Elevator/Target": 90.0},
    "there": {"Elevator/Height": 89.0, "Elevator/Target": 90.0},
    "top": {"Elevator/Height": 150.0, "Elevator/Target": 150.0},
    "no target": {"Elevator/Height": 48.0, "Elevator/Target": None},
    "no value": {"Elevator/Height": None, "Elevator/Target": 90.0},
    "no robot": None,
}


class Widget:
    def __init__(self, canvas):
        frame = canvas.layer()
        frame.text(14, 4, "ELEVATOR CM", "#9A9A9A")
        frame.fill(4, 120, 52, 4, "#9A9A9A")                # the base
        frame.fill(10, 64, 4, 56, "#9A9A9A")                # the two outer rails, which stay still
        frame.fill(46, 64, 4, 56, "#9A9A9A")
        self.moving = canvas.layer()
        self.number = canvas.layer()

    def draw(self, values):
        height, target = number(values, "Elevator/Height"), number(values, "Elevator/Target")
        self.moving.clear()
        self.number.clear()
        if target is not None:                              # a mark each side, level with the carriage's middle
            y = 113 - self.up(target, 82)
            self.moving.fill(0, y, 8, 4, "amber")
            self.moving.fill(52, y, 8, 4, "amber")
        if height is None:
            self.number.text(62, 64, "NO ROBOT" if values is None else "NO VALUE", "#9A9A9A")
            return
        there = target is not None and abs(height - target) <= TOLERANCE
        colour = "green" if there else "white"
        top = 68 - self.up(height, 40)                      # the second stage goes up half as far...
        self.moving.fill(16, top, 3, 52, "#9A9A9A")
        self.moving.fill(41, top, 3, 52, "#9A9A9A")
        self.moving.fill(16, top, 28, 3, "#9A9A9A")
        self.moving.fill(20, 110 - self.up(height, 82), 20, 10, colour)     # ...as the carriage inside it
        text = str(round(min(999, max(-99, height))))       # what three digits can show
        wide = 30 * len(text) - 6
        big_number(self.number, 111 - wide // 2, 48, text, colour, w=24, h=50, t=6)

    def up(self, height, pixels):
        return round(pixels * min(1.0, max(0.0, height / MAX_HEIGHT)))
```

## Trying it

Python 3.9 or later. The library is needed for `--mock` too.

```
python3 -m pip install "bbr-buttonboard[networktables]"

python3 widget.py --mock          # nothing plugged in: writes widget-<sample>.png
python3 widget.py --demo          # on the real display, with the made-up values
python3 widget.py --team 1234     # the real thing
```

If `pip` says the environment is externally managed, make one first: `python3 -m venv .venv`, then `. .venv/bin/activate`. On Windows it is `py` in place of `python3`. The board has to be in its normal `frc` mode or another mode with the config port, and only one program can use it at a time: close the config app's browser tab first.

## Drawing

`canvas.layer()` makes a layer: a group of shapes that change together. Shapes stay until `clear()`. So put what never changes on a layer of its own in `__init__`, and in `draw()` clear and draw the ones that move. `canvas.flush()` works out what changed and sends only that.

| Call | Draws |
|---|---|
| `layer.line(x0, y0, x1, y1, colour)` | A line, one pixel thick |
| `layer.poly(points, colour, closed=False)` | Lines joining a list of `(x, y)` points. Not filled |
| `layer.rect(x, y, w, h, colour)` | The outline of a rectangle |
| `layer.fill(x, y, w, h, colour)` | A solid rectangle. The only solid shape there is |
| `layer.box(cx, cy, w, h, degrees, colour)` | The outline of a rectangle about its centre, turned clockwise |
| `layer.circle(cx, cy, r, colour)` | The outline of a circle |
| `layer.arrow(x0, y0, x1, y1, colour)` | A line with a head at the second point |
| `layer.text(x, y, text, fg, bg="black")` | Text, its top left at `(x, y)` |
| `layer.clear()` | Empties the layer. The panel changes at the next flush |

- `(0, 0)` is the top left, `x` goes right and `y` goes down. Decimals are fine. Shapes are cut at the edge of the panel.
- A `rect` or `fill` covers `x` to `x + w - 1` and `y` to `y + h - 1`.
- In a layer, later shapes go on top of earlier ones.
- Clearing a layer and drawing the same shapes again sends nothing and does not flicker, so `draw()` can start afresh every time.
- **There is one size of text**: each letter is 12 wide and 16 high, so `n` letters take `12 * n` pixels. Letters that do not fit are dropped without a word. Only the characters on a US keyboard exist: no degree sign, no arrows, no emoji.
- **Each letter is a solid block** of its `bg` colour. On a coloured `fill`, give `bg` the same colour, or it gets a black box.
- **For a number to read across a room**, use `big_number`. Ordinary text is for labels.
- A solid dot is a small `fill`. A thick line is a few lines side by side, each moved over at right angles to it: moved only up and down, an upright one stays thin.
- Colours are `"#RRGGBB"` or one of: black, white, red, green, blue, yellow, cyan, magenta, orange, purple, pink, amber, lime, teal, alliance_red, alliance_blue. There is no "gray" or "grey": use `"#9A9A9A"`.
- **Keep changing text the same length**, with a format such as `f"{v:4.1f}"`. It then covers the old text in one go and does not flicker.
- About 150 messages a second reach the display, and each colour of lines or fills, and each piece of text, is one. Round a value before drawing it, so that noise does not redraw it. Do not change dozens of colours every pass.

**Big digits.** `big_number` in the script draws digits, `-` and `.`, and returns the width it used. `n` digits take `n * (w + t) - t` pixels, and a point `2 * t` more. The usual size suits two digits; `w=28, h=50, t=6` suits three and a point.

## Making it good

- One idea, readable at a glance by someone driving a robot. Leave out what they will not act on.
- **Do not just rename the battery gauge.** Draw the thing itself: a height goes up the side, an angle turns, a position is a dot on a field, a yes or no is a whole block of colour. The number that matters most is in big digits.
- **Text never sits on a drawing.** Each letter has a solid background, so it cuts a hole in whatever is under it. Give the drawing and the words a column or a row each.
- Colour the thing itself to say how it is, and leave out words that say it again, such as `AT TARGET` or `MOVE ELEVATOR`. What is always on the screen should not be in the colour that means good.
- If they want to know when something is right, and what is right changes in a match, the target has to come from the robot too. Read it as a second name, say that you added it, and give the line that publishes it. If they gave you one fixed number, a constant will do.
- Use the whole panel, and say each thing once: a unit goes with the title or the number, not both.
- White for what matters, `#9A9A9A` for labels, one accent colour. Red only for trouble.
- **Never show an old value as if it were true.** With no robot, or a value that is missing, say which, as `NO ROBOT` and `NO VALUE` do above.
- Decide what a value outside its range does, such as a number with too many digits to fit. If one value is missing, still show the others.
- Make a sample for every way it can look: normal, each warning, the largest and smallest values, and no data.

## Values from the robot

`source.poll()` gives a dict with every name in `NAMES`, or None when the robot is not connected. A name the robot has not published is None. Numbers come as `float` or `int`, booleans as `bool`, text as `str`, arrays as lists. Check before you use one: the robot may not have started.

**Use the names exactly as you were given them, and never add or remove a `/` at the front.** `Elevator/Height` is `/SmartDashboard/Elevator/Height`, which is what `SmartDashboard.putNumber("Elevator/Height", ...)` publishes. `/Elevator/Height` is somewhere else. In your answer, say the full path of each name the widget reads. If the display says `NO VALUE`, the robot is there and the name is wrong: they can look it up in Glass, Elastic or AdvantageScope.

A WPILib robot publishes them like this:

```java
SmartDashboard.putNumber("Battery", RobotController.getBatteryVoltage());     // in robotPeriodic()
SmartDashboard.putBoolean("Has Piece", intake.hasPiece());
```

**Angles.** In WPILib, 0 is straight ahead and positive turns anticlockwise seen from above, which is the opposite of a compass. With ahead at the top of the panel, a pointer `r` long from `(cx, cy)` ends at `(cx - r * math.sin(a), cy - r * math.cos(a))`, with `a = math.radians(degrees)`. Not every robot keeps to this, so put the direction in a constant and ask them to check that turning left goes left on the display. 190 and -170 are the same direction: decide what a difference between two angles should be, the short way round or the way the mechanism can really go.

A few things are there without any robot code. `/FMSInfo/IsRedAlliance` is a boolean, and `/FMSInfo/MatchNumber`, `/FMSInfo/EventName` and `/FMSInfo/GameSpecificMessage` say what they are. The match time is not: publish `DriverStation.getMatchTime()`.

## Values from somewhere else

`source` can be anything with a `poll()` that returns a dict, or None for no data. It must return at once: a slow request in `draw()` or `poll()` freezes the display. So fetch in a thread, and give every request a timeout:

```python
import json
import threading
import urllib.request


class Fetched:
    """Calls fetch() every `every` seconds in the background. poll() is None once the last answer is too old."""

    def __init__(self, fetch, every=60):
        self.fetch, self.every = fetch, every
        self.values, self.at = None, 0.0
        threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self):
        while True:
            try:
                self.values = self.fetch()
                self.at = time.monotonic()
            except Exception as e:
                print(f"fetch failed: {type(e).__name__}: {e}", file=sys.stderr)
            time.sleep(self.every)

    def poll(self):
        return self.values if time.monotonic() - self.at < 3 * self.every + 15 else None


def fetch():
    req = urllib.request.Request("https://example.com/data.json", headers={"User-Agent": "button-board-widget"})
    with urllib.request.urlopen(req, timeout=10) as r:
        answer = json.load(r)
    return {"Battery": answer["volts"]}
```

Then change the rest of the script to match:

- In `main()`, take out the `--team` and `--server` options, and put `else: source = Fetched(fetch, every=600)` in place of everything between `if a.demo:`'s two lines and `while True:`. Keep `--demo` and `--mock`.
- Add `ap.add_argument("--fetch", action="store_true", help="get the values once and print them")`, and after the `--mock` lines `if a.fetch: return print(fetch())`.
- Take out `NAMES` and the `NetworkTablesSource` import, but keep `MappingSource`: `--demo` uses it. Install plain `bbr-buttonboard`, without `[networktables]`.

And when you write `fetch()`:

- **`--mock` and `--demo` never call it**, so they cannot show that it works. Run `python3 widget.py --fetch` if you can. If not, ask the person to run it before anything else and paste back what it prints, unless it is private. Do not trust your memory of what a service returns: the exact form of its dates and names is where these go wrong.
- The values can be anything `draw()` understands: numbers, text, lists. Make `SAMPLES` the same shape.
- Ask no more often than the service allows. If you do not know, 10 minutes suits most things and once a minute is plenty. `poll()` goes on giving the last answer until three fetches in a row have failed: ask more often if that is too old to show.
- Work out times in the time zone of the place they are about, which is often not the computer's. Use the zone or offset the service gives.
- Say which service you chose, and what it asks of its users, such as a key, a credit, or no commercial use.
- If Python on a Mac says `CERTIFICATE_VERIFY_FAILED`, they run `Install Certificates.command` in the Python folder in Applications. Never turn the check off.
- On a competition field the Driver Station laptop has no internet.
