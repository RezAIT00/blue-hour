# Survey of Greene Street, Canal to Grand and Broome to Spring

Data for the game: `src/world/street/survey.ts`. Metres. x = 0 is the middle of the road, north is -Z. `at` counts north from the south-east house corner of the block.

## The main measures
| | Canal to Grand | Broome to Spring | how |
|---|---|---|---|
| Side of the even numbers | **east = right = +x** | same | measured (tax lots, 1905 map) |
| Length, house corner to house corner | **143.4** | **145.8** | measured (building outlines) |
| Between the fronts | **15.24** (50 feet), fronts at x = ±7.62 | same | measured (written on the 1905 map, both ends) |
| Road, kerb to kerb | 8.43 | 8.23 | measured (city kerb lines) |
| **Kerb in the game, both** | **x = ±4.2** | same | one figure for all joints |
| Pavements | 3.42 each | 3.42 each | **guess: made equal**, see doubts |
| Climb from south to north | **0.65** (0.45 %) | **1.59** (1.1 %) | measured (city spot heights, road middle 3.24 to 3.97 m and 5.08 to 6.75 m) |
| Grand / Spring Street, between the fronts | 15.1 / 15.2, road 10.4 / 9.1 | | measured |
| Heading | 32.7 degrees east of north | 32.4 | measured |
| Road surface | Belgian block, whole length; crossings asphalt | same | photographs |
| Crown 9 cm, kerb 15 cm, pavement falls 2 % | | | **guess** (usual figures) |

Profile across the street, height above the middle of the road: gutter -0.09, kerb +0.06, foot of the fronts +0.13. In code: `profile(x)`.


**Canal to Grand, west side, left, odd**

| No. | from | to | width | height | storeys | bays | material | sure (width, height, bays, look) |
|---|---|---|---|---|---|---|---|---|
| 1-13 | 2.1 | 56.0 | 53.9 | 26.5 | 6 (5.6 3.9 3.9 3.9 3.9 3.7) | 24 | metal | m g g g |
| 15-17 | 56.0 | 68.0 | 11.95 | 26 | 6 (5.4 4.4 4.1 3.9 3.7 3.3) | 6 | iron | m m g p |
| 19-21 | 68.0 | 81.9 | 13.95 | 24.4 | 5 (5.5 4.6 4.3 4.1 3.9) | 6 | iron | m m m p |
| 23-25 | 81.9 | 93.9 | 12 | 24.2 | 5 (5.4 4.5 4.3 4.1 3.9) | 6 | iron | m m m p |
| 27 | 93.9 | 100.4 | 6.5 | 17 | 4 (4.7 3.9 3.7 3.4) | 3 | iron | m m p p |
| 29 | 100.4 | 106.2 | 5.75 | 21.4 | 5 (5.6 4.5 3.8 3.8 3) | 3 | iron | m p p p |
| 31 | 106.2 | 113.9 | 7.75 | 23.3 | 5 (5.3 4.4 4.2 4 3.8) | 3 | iron | m m m p |
| 33 | 113.9 | 143.4 | 29.5 | 27.9 | 5 (5.9 5 4.7 4.5 4.3) | 12 | iron | m p m p |

**Canal to Grand, east side, right, even**

| No. | from | to | width | height | storeys | bays | material | sure (width, height, bays, look) |
|---|---|---|---|---|---|---|---|---|
| 2-6 | 0.0 | 31.0 | 31 | 26.2 | 6 (5.2 4.2 4 3.9 3.8 3.6) | 9 | brick | m m m p |
| 8 | 31.0 | 37.7 | 6.7 | 26.2 | 6 (5.2 4.2 4 3.9 3.8 3.6) | 3 | iron | m m m g |
| 10-14 | 37.7 | 55.3 | 17.6 | 24.3 | 5 (5.3 4.5 4.3 4.1 3.9) | 8 | iron | m m m p |
| 16 | 55.3 | 61.8 | 6.55 | 26 | 6 (5.4 4.3 4 3.9 3.7 3.5) | 3 | iron | m m m p |
| 18 | 61.9 | 68.4 | 6.55 | 26 | 6 (5.4 4.3 4 3.9 3.7 3.5) | 3 | iron | m m m p |
| 20-26 | 68.4 | 91.2 | 22.8 | 26.2 | 6 (5.7 4.5 4.1 3.9 3.75 3.2) | 10 | iron | m m m p |
| 28-30 | 91.2 | 106.2 | 15 | 23.2 | 5 (5.6 4.8 4.3 4.1 3.9) | 6 | iron | m m m p |
| 32 | 106.2 | 113.7 | 7.45 | 23.8 | 5 (5.6 4.75 4.3 4.1 3.7) | 3 | iron | m m m p |
| 34 | 113.7 | 121.1 | 7.45 | 23.8 | 5 (5.3 4.5 4.3 4.1 3.9) | 4 | iron | m m m p |
| 36 | 121.1 | 143.4 | 22.3 | 23.5 | 5 (5 4.3 4.1 4 3.8) | 7 | brick | m p m p |

**Broome to Spring, west side, left, odd**

| No. | from | to | width | height | storeys | bays | material | sure (width, height, bays, look) |
|---|---|---|---|---|---|---|---|---|
| 55 | 0.0 | 31.2 | 31.2 | 23.5 | 5 (5.2 4.4 4.2 4 3.8) | 10 | brick | m m m p |
| 57-63 | 31.2 | 61.4 | 30.2 | 25.9 | 6 (5.4 4.3 4.1 3.9 3.7 3.3) | 12 | brick | m m g p |
| 65 | 61.4 | 69.2 | 7.75 | 22.7 | 5 (5.3 4.4 4.2 4 3.7) | 3 | iron | m m m p |
| 67 | 69.2 | 77.0 | 7.85 | 22.8 | 5 (5.3 4.4 4.2 4 3.7) | 3 | iron | m m m p |
| 69-71 | 77.0 | 88.4 | 11.4 | 23.6 | 5 (5.4 4.5 4.3 4.1 3.9) | 5 | iron | m m m p |
| 73 | 88.4 | 99.8 | 11.4 | 23.6 | 5 (5.4 4.5 4.3 4.1 3.9) | 5 | iron | m m p p |
| 75 | 99.8 | 107.5 | 7.75 | 23.5 | 5 (5.4 4.5 4.3 4.1 3.9) | 3 | iron | m p m p |
| 77 | 107.5 | 114.9 | 7.35 | 23.3 | 5 (5.4 4.5 4.3 4.1 3.8) | 3 | iron | m m m p |
| 79 | 114.9 | 122.8 | 7.9 | 16.4 | 4 (4.6 3.9 3.7 3.4) | 3 | brick | m m m g |
| 81 | 122.8 | 130.4 | 7.65 | 24.2 | 5 (5.5 4.6 4.3 4.1 3.9) | 3 | iron | m m m p |
| 83-85 | 130.4 | 145.8 | 15.35 | 15.5 | 3 (4.9 4.7 4.3) | 5 | brick | m m g p |

**Broome to Spring, east side, right, even**

| No. | from | to | width | height | storeys | bays | material | sure (width, height, bays, look) |
|---|---|---|---|---|---|---|---|---|
| 56 | 0.0 | 30.9 | 30.9 | 24.4 | 5 (5.2 4.5 4.3 4.1 3.9) | 10 | brick | m m m p |
| 58-60 | 30.9 | 46.2 | 15.3 | 23.2 | 5 (5.3 4.5 4.2 4 3.8) | 6 | iron | m p m p |
| 62-64 | 46.2 | 61.2 | 14.95 | 22.9 | 5 (5.2 4.4 4.2 4 3.8) | 6 | iron | m m m p |
| 66-68 | 61.1 | 76.8 | 15.6 | 23.2 | 5 (5.3 4.5 4.2 4 3.8) | 7 | iron | m m m p |
| 70 | 76.8 | 84.6 | 7.85 | 15.4 | 4 (4.6 3.6 3.4 3.1) | 3 | brick | m m m p |
| 72-76 | 84.6 | 107.3 | 22.7 | 22.9 | 5 (5.3 4.4 4.2 4 3.7) | 10 | iron | m m m p |
| 78 | 107.3 | 114.9 | 7.6 | 23.2 | 6 (4.6 3.8 3.7 3.6 3.4 3.1) | 4 | stone | m m m p |
| 80-82 | 114.9 | 130.2 | 15.25 | 23.3 | 5 (5.4 4.5 4.2 4 3.8) | 6 | iron | m p m p |
| 84-86 | 130.2 | 145.8 | 15.65 | 25.8 | 6 (5 4.1 4 3.9 3.7 3.4) | 6 | brick | m m m p |

m = measured, p = read from photographs, g = guess. Height is the main cornice above the pavement; mansard, pediments and roof houses come on top.
Storey heights: the sum is held by the measured height. The single storeys of 20-26, 28-30, 32 and 34 are read from the 2021 photograph (±0.2 m), all others follow the same proportion and are a guess.

## Where it comes from
| Source | What for | Terms |
|---|---|---|
| New York City open data, Building Footprints (5zhs-2jue) | house outlines, roof heights, year | free to use, city's open data terms, no warranty |
| NYC Planimetric Database, Curbs (5xvt-8cbk), Elevation Points (9uxf-ng6q); Centerline (inkn-q76z) | kerbs, heights of the road, axis | same |
| MapPLUTO tax lots, Department of City Planning | lots, frontage, floors | same |
| Sanborn insurance maps, Manhattan vol. 1, 1905, plates 45 and 46 (Wikimedia Commons) | street width 50', wall heights in feet, storeys | public domain |
| Landmarks Preservation Commission, SoHo-Cast Iron Historic District Designation Report, 1973 (Internet Archive, machine-read text) | bays, storeys, foundry, material, order of the parts | looked up only, no text or picture taken over |
| New York State aerial photograph | check of kerbs | looked at only |
| Photographs on Wikimedia Commons, list below | look, bays, storeys, match shots | CC BY / CC BY-SA. Looked at and measured from; never shipped, traced or committed. They lie in `out/O3/ref` |

Not used: 1940s.nyc (tax photographs). Its access rules refuse AI agents by name. Before I had read them I had fetched two pictures as a test of the address; they were thrown away unseen. HABS: the Library's search did not answer; nothing from it is in here.

## What is doubtful, worst first
1. **1-13 Greene (11 Greene Street, finished 2021), 54 m of the west side at Canal.** Only its outline and total height (34.1 m with roof houses) are measured. That it is white metal with a corbelled roof line and many narrow windows is from newspaper texts. Bays, storeys and the 26.5 m street wall are a guess.
2. **29 Greene** was cut down to two storeys (10.9 m, still so in the outlines) and has been rebuilt since. 21.4 m and five storeys are read from the photograph "Lower Manhattan (26196777079)", ±0.7 m. The tax data says 6 floors.
3. **Pavements left and right.** The raw city lines would give 4.4 m west and 2.0 m east, but kerbs and houses are shifted against each other by about 0.65 m in the same direction on all 30 street pieces around, so the data sets do not lie on each other. Corrected: about 3.9 and 2.9, ±0.3. The 2021 photograph says the east pavement is 3.5 to 4.3 instead. Neither is good enough; both are 3.42 here.
4. **15-17 and 57-63 Greene:** number of bays is a guess.
5. Added roof storeys (20-26, 58-60, 75, 80-82) are in the city's roof heights but not in ours.
6. Stoops, fire escapes and colours are from photographs of 1995 to 2021, not all of one year.

## Match shots (proposal)
| | Photograph | Shows |
|---|---|---|
| north | "Narrow Street (12669674474)", 2014, CC BY 2.0 | from the road in the Canal block looking **north** over Grand, evening, damp block paving. Left, near to far: 23-25, 27, 29 (still low), 31, 33; right: 28-30, 32, 34 behind scaffold, 36 |
| iron | "SoHo Manhattan September 2025 314", CC BY 4.0 | from the north-west corner of Grand: 36, 34, 32, 28-30, 20-26, 18 |
| wet | "Lower Manhattan (26196777079)", CC BY 2.0 | from the east pavement by 34 looking south-west, wet: 33, 31, 29, 27, 23-25, 19-21, 15-17 |
| reserve for the second block | "Burton 69-Greene-Street-NY 2021-06-25 10-31", CC BY-SA 4.0 | from the road near Spring looking south: 72-76, 70, 66-68, 62-64 left; 73, 69-71, 65-67, 57-63 right. Both kerbs free |
| reserve | "Ksubi 26-Greene-Street 2021-06-25 10-42", CC BY-SA 4.0 | 34, 32, 28-30, 20-26, 18. Best view of the iron itself, kerb, steps, lamp |

Others at hand: "8-34 Greene Street" (2011), "8-34 Greene Street in 1990s", "Soho Street (25464598943)", "23-25 Greene Street, NYC, mid-1990s", "72 Greene Street from north / from south", "75 Grand Street colonnade" (is the Greene side of no. 33), "Greene Street in Soho, Manhattan" and "Cast Iron Architecture (12668490613)".

## Measured again through the cameras of the match shots (26 Dec, 22:00 to 22:15)
S5 solved the three cameras against this survey (`tools/critic/match.json`, miss 23, 11 and 4 px on average). Through them a pixel of a photograph gives a place on the building line, so single measures could be read back:
- **36 Greene**, from the 2025 photograph, 5 to 10 cm sure: windows from the south edge 1.64-2.68, 3.14-4.40, 7.20-8.63, 10.69-12.22, 14.20-15.68, 18.60-19.76, 20.41-21.66 m; sills and heads above the road 5.95-8.84, 10.57-13.21, 14.60-16.89 m, the top row guessed from these. Rim of the cornice 23.5 to 23.8 m (city roof figure 22.6).
- **33 Greene**, from the 2014 photograph: rim of the cornice 27.8 to 28.5 m above the road (city roof figure 25.6). Its storeys were stretched by the same share: a guess.
- **28-30 Greene**: five free columns at an even 2.4 m; bases of the second storey 5.9 m, rings 7.1 m, capitals to 9.7 m, belt cornices 10.3 and 14.8 m, main cornice 23.5 to 24.2 m, gable of the great dormer 29 m, side dormers 28 m.
