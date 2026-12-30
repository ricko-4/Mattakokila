> **Scope note:** this repository contains the web app only. The CAD described below is generated and exported by the app itself (`src/cad/mattakokilaStl.ts`, STL download section). The separate `firmware/`, `analysis/` and `circuits/` folders and the Python generators (`mattakokila_solver.py` etc.) mentioned below are not included here.

# Mattakokilā

A modular tensegrity string instrument. Carbon-fibre struts float inside a web of tuned steel wires. The wires are both the structure and the strings. Add modules to make it longer; coils make notes sustain for as long as you like.

## What is in this folder

| Folder | Contents |
|---|---|
| `cad/` | 4-module assembly as **STL** (mm, plus one STL per part group) and **OBJ + MTL** (coloured); general-arrangement drawing, exploded hub detail, isometric renders (4 and 8 modules); `coil_wire_map.json` |
| `circuits/` | 3 schematic sheets (PNG): signal chain, drivers / bus / power, system architecture |
| `firmware/` | Node firmware (RP2040), master firmware (Teensy 4.1), shared headers, host tests |
| `analysis/` | Equilibrium and stability results, wire gauge / note schedule (`wire_schedule.csv`), press-response plot |
| `*.py` | Generators: `mattakokila_solver.py` (physics), `_tune_press.py`, `_cad.py`, `_schematic.py`, `gen_wiretable.py` |

Rebuild everything: `python mattakokila_cad.py --modules 8`, `python mattakokila_tune_press.py --modules 8`, `python mattakokila_schematic.py`, `python gen_wiretable.py --modules 16`. Needs numpy, scipy, matplotlib.

## The design

**One module** = 3 struts (CFRP tube 20/17 mm, 600 mm node to node) + wires. **Modules share hubs:** the top ring of module *m* is the bottom ring of module *m+1*. Chirality alternates (+150° / −150° twist) so the stack stays straight.

| N modules | Length | Struts | Hubs | Wires | Ring diameter |
|---|---|---|---|---|---|
| 4 (drawn) | 1.84 m | 12 | 15 | 27 | 0.40 m |
| 8 | 3.67 m | 24 | 27 | 51 | 0.40 m |
| 12 | 5.51 m | 36 | 39 | 75 | 0.40 m |

Rule: length = N × 459 mm, wires = 6N + 3.

### Why the hubs are shared (a change from the original concept)
My first attempt linked separate modules by cables only. The solver showed this cannot work: tension-only links between self-balanced modules simply go slack. A stack needs struts that cross the interface, so **adjacent struts meet at a machined brass hub** (a ball joint with two sockets). The "nothing but wires touches the rods" idea therefore holds only inside a single module. The benefit is that vibration crosses the hubs between modules.

### Physics results (`mattakokila_solver.py`)
- Struts rigid, steel wires as springs, free-standing equilibrium solved by Newton iteration. Stability = all eigenvalues of the reduced stiffness matrix positive.
- Stable with **every wire taut** at every length tested, 1 to 24 modules. Wire tension 58–137 N, peak strut thrust 175 N.
- **Stiffness falls with length** (softest mode: 525 N/m at N=1, 57 N/m at N=4, 12.8 N/m at N=8, 0.18 N/m at N=24), like a long beam. Long arrays need the rubber-pad hub cradles (every 4th ring in the CAD).
- **Chord morphing is real.** N=4, one interior hub pressed inward: 5 N moves it 0.8 mm and retunes wires by about ±70 cents; 20 N moves it 3.3 mm and retunes 15 of 27 wires by up to +259 / −308 cents, some up, some down (`analysis/press_response.png`).

### Notes: wire tension is fixed by geometry, so gauge sets the pitch
Equilibrium fixes each wire's tension, so you pick the **note with the wire's mass per length**: μ = T / (2Lf)². `wire_schedule.csv` lists a D-minor-pentatonic gauge for every wire, rotated per module so each module has a different chord. About a third of wires come out as wound bass strings (up to ~30 g/m for the lowest). The 0.5 mm plain wire used in the solver has the same stiffness as the thin core of a wound string, so tensions stay as solved.

## Electronics (see `circuits/`)
Per module: one RP2040 board with an ADS8688 (8-ch, 16-bit), 3 HX711 load cells (strut press force), 3 electromagnet sustain drivers, MAX3485 RS-485, analog audio sum/driver. Pickups: 1 piezo per hub + 1 per strut.
- **One M12 8-pin cable per module** carries +12 V, RS-485, ENUM and balanced audio. Plug in the next module and it auto-numbers itself.
- The analog audio sums along the chain to the master's XLR output, so the instrument is amplified without any DSP.

### Sustain ("endless" notes)
Each strut carries an outrigger coil 3.5 mm from the nearest wire (`coil_wire_map.json`). The firmware tracks that wire's pitch and drives the coil at it; a **sustain pedal** keeps the note alive, a **freeze pedal** holds all sounding notes at their current pitch. Because the coil is a single-ended driver with a DC bias, force ≈ I_dc · I_ac.

## Firmware
- `mattakokila_node_rp2040` (arduino-pico): 12.5 kS/s × 8 channels, ×4 decimation, 512-pt FFT pitch tracking (6.1 Hz bins, parabolic interpolation), HX711, PWM NCO sustainer, RS-485 slave.
- `mattakokila_master_teensy41`: enumeration, polling every ~20 ms per node, **MPE MIDI** (1 wire = 1 channel, per-note pitch bend ±48 st), press force as CCs, footswitches.
- **Tested on a PC** (`firmware/test`, `g++ -std=c++17`): the FFT pitch tracker finds 4 simultaneous bent wires within ±1.1 cents (40-count noise), and the protocol parser round-trips and rejects corrupted frames.
- Both sketches pass a type / syntax check against stubbed Arduino and Pico APIs.

## Known limits (please read)
1. **Not built or run on hardware.** The sketches have not been compiled for the RP2040 or Teensy targets. Verify the ADS8688 SPI frame format and range codes against its datasheet before powering the analog board. Current-limit and HX711 scale constants need bench calibration.
2. **Model simplifications:** linear-elastic, no gravity or damping, hub as a single concurrent node, end ring held by the stand in the press test. Wire pitch shifts follow from the solved tension only; real wires add bending stiffness and hub compliance. Experimental validation (step 4 of the build plan) is needed.
3. **CAD is a mesh, not STEP.** No CAD kernel was available here, so parts are STL/OBJ (good for rendering, 3D printing mock-ups and importing as reference geometry; not editable features). Wires are drawn 2 mm thick for visibility (real 0.5 mm). Hub, turnbuckle and socket details are representative, not machined drawings.
4. **Coil outrigger arms are about 86 mm long.** An arm that long with a coil on the tip can resonate inside the playing range. Use a stiff 9 mm CFRP rod, a light coil, and damp it. Expect to iterate.
5. **Coil sustain is unproven in this configuration.** A coil at 3.5 mm from a 0.5 mm wire is a precision mounting problem, and the wire moves by the amount you press.
6. A piezo hears every wire on its hub (about 4 to 5). The tracker separates them by expected pitch window, so wires tuned a semitone apart on the same hub can be confused.
7. Mid-array rubber cradles damp those hubs; tune expectations for the sound of the supported rings.

## Suggested build order
1. One module with 3D-printed hub mock-ups and hand turnbuckles; measure real wire tension versus the solver. 2. Add piezos and the node board; check pitch tracking against a tuner. 3. Add load cells and calibrate press force. 4. Add one coil and test sustain on a single wire. 5. Add modules one at a time.
