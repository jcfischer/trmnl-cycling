# Bike or Train?

This TRMNL recipe compares the forecast at home when you leave for work
with the forecast at work when you leave for home. It polls hourly without
an API key. The larger layouts show temperature, forecast precipitation in millimetres
for the hour containing departure, wind relative to the ride and total wind
speed. The footer shows the older of the two model updates in local time.

## Install

Run the following from the repository root and [import the archive](https://help.trmnl.com/en/articles/10542599-importing-and-exporting-private-plugins)
as a private plugin.

```sh
zip -j bike-or-train.zip src/settings.yml src/*.liquid
```

Replace the two Zürich landmarks with points near your home and workplace.
TRMNL sends these coordinates to MET Norway. For privacy, use nearby landmarks
and keep the precision to four decimal places or fewer. Set your TRMNL time
zone to the commute location. Enter local times in 24-hour HH:MM format.
The ride home must start later on the same day.

## How to read the display

With no days selected, Monday through Friday are commute days. Selecting
days replaces that schedule. Select all seven to commute daily.

Before the morning departure, both legs determine the recommendation.
Afterwards, the display compares departures up to two hours either side
of the planned return in one-hour steps. It excludes past departures,
freezing conditions, strong winds and heavy precipitation. It prefers
less precipitation, then lighter wind, then the time closest to the plan.
After the planned return it previews the next scheduled day.

On Saturdays and Sundays without a commute, the display looks for two
consecutive hours near home between 08:00 and 18:00 local time. It checks
daylight at the start, midpoint and end using the home coordinates and
[NOAA solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF).
The estimate assumes a level horizon. Nearby mountains and buildings can
shorten actual daylight. Commute times are independent of daylight.

The display ranks suitable daylight windows by total precipitation and
then peak hourly wind. The full screen highlights both recommended hours
on a single timeline with up to two adjacent hours on either side.
If no window qualifies, the display shows the first available daylight
pair, or the first available forecast pair when daylight is too short,
and suggests skipping the ride. After 16:00 it previews the next day.

A pending leg lies beyond the hourly forecast range. The recommendation
waits until both upcoming rides are covered. The full screen also shows
adjacent hours when available. The quadrant omits wind details.
Forecasts use the hour starting on the UTC hour boundary containing the ride.
They describe the departure points, not road conditions along the route.

Wind direction refers to where wind comes from. The plugin estimates a straight
line between the points and reverses it for the trip home. Wind within 45°
of the direction of travel is a headwind. The opposite sector is a tailwind.
Other directions are crosswinds. Arrows show where the wind blows relative
to the bike, with the rider facing up. Speeds below 4 km/h count as calm.

The advice uses illustrative thresholds, in order of priority. It suggests
the train for temperatures at or below 0°C, wind from 35 km/h or precipitation
from 2 mm. It suggests a jacket for lighter precipitation, then allows
extra time for headwinds from 20 km/h. Temperatures and wind speeds are
rounded for these comparisons. A missing required forecast or a model update
older than 12 hours suppresses advice when the template renders.

## Development

Run `node --test test/*.cjs` for the forecast checks. With
[trmnlp](https://github.com/usetrmnl/trmnlp) installed, run `trmnlp lint`
and `trmnlp serve`. Check the four sizes at http://localhost:4567.
The [two polling URLs](https://help.trmnl.com/en/articles/12385769-missing-data-in-multiple-polling-urls)
must stay in home, work order. Shared Liquid captures the footer and script
for each [Framework v3](https://trmnl.com/framework/docs/3.4/v3_upgrade_guide)
layout. TRMNL supplies the view wrapper.

Forecasts adapted from [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The plugin selects departure hours, converts units and derives wind labels
and advice. Review the [API terms](https://api.met.no/doc/TermsOfService)
and update the identifying user agent if publishing your own fork.
