# Equipment lighting controls

Edit [EquipmentLighting.ts](../src/data/EquipmentLighting.ts).

- Change `intensity` to brighten or dim every equipment underglow and supplementary lamp effect. The default is `1.2`. Set it to `1` for the previous underglow brightness.
- Change `spread` to widen or narrow every light footprint. The default is `1.15`. Set it to `1` for the previous width.
- Change `color` from `null` to a hex value such as `0xffcf8f` to give every equipment light the same tint.
- Leave `color` as `null` to use the individual values in `colors`, including PC, console, streaming, VR, recreation, seating, arcade, office, and tournament.
- The `period` values control day, evening, and night separately. Day remains subtle.

The new light sources include arcade marquee bars, seating lamps, a local office desk lamp, and tournament floodlight fixtures. Floor light spill, fixture bodies, and emitter halos are batched. The office lamp reuses an existing point-light slot. The removed broad warm light over the PC section stays disabled.
