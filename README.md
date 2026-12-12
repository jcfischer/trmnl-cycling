# Bike or Train?

This TRMNL recipe compares the forecast at home when you leave for work
with the forecast at work when you leave for home. It polls hourly without
an API key. The larger layouts show temperature, forecast precipitation in millimetres
for the hour containing departure, wind relative to the ride and total wind
speed. The footer shows the older of the two model updates in local time.

## Install

[Download bike-or-train.zip](https://github.com/jcfischer/trmnl-cycling/releases/latest/download/bike-or-train.zip)
and [import it into TRMNL](https://help.trmnl.com/en/articles/10542599-importing-and-exporting-private-plugins)
as a private plugin. You can upload the [bike and train icon](assets/bike-or-train.svg)
separately on the plugin settings page.

To build the import ZIP from source, run this command in the repository root.

```sh
zip -j bike-or-train.zip src/settings.yml src/*.liquid
```

Use **Home location** and **Work location** to search for a city, address
or postal code. Pick a match from each list. You can also enter coordinates
directly, for example `47.3769,8.5417`. If upgrading from the four numeric
fields, reselect both locations. The defaults are two points in Zürich.

Choose distinct points so the plugin can estimate the direction of travel.
If you live and work in the same city, try two nearby public landmarks.
TRMNL sends the coordinates to MET Norway rounded to four decimal places.

The plugin estimates the home time zone locally from the forecast coordinates. Near a border or on
an island, select the correct zone from **Home time zone override**
if the estimate is wrong. Leave it blank for automatic detection. Both
departures and the forecast update use home time regardless of the device
time zone. Enter local times in 24-hour HH:MM format.
The ride home must start later on the same day.

## How to read the display

With no days selected, Monday through Friday are commute days. Selecting
days replaces that schedule. Select all seven to commute daily.

Before the morning departure, both legs determine the recommendation.
Afterwards, the display compares departures up to two hours either side
of the planned return in one-hour steps. It excludes past departures,
conditions outside your temperature, wind and precipitation limits. It prefers
less precipitation, then lighter wind, then the time closest to the plan.
After the planned return it previews the next scheduled day.

On Saturdays and Sundays without a commute, the display looks for a
ride near home between 08:00 and 18:00 local time. Choose one to four
consecutive hours (default two). The plugin checks daylight at the start
and midpoint of each hour and at the finish using the home coordinates and
[NOAA solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF).
The estimate assumes a level horizon. Nearby mountains and buildings can
shorten actual daylight. Commute times are independent of daylight.

Every hour must meet the weather limits. The plugin ranks qualifying
windows by total precipitation and then peak hourly wind. Cards show the
first and last hours of the ride. A one-hour ride has one card. The full
timeline highlights all selected hours. If no window qualifies, the
display explains the first failed limit in the driest daylight candidate
or reports insufficient daylight. After the last possible start time
(18:00 minus the selected duration), it previews the next scheduled day.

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

## Weather preferences

These preferences apply to commute and recreational forecasts.

Choose **Metric** (°C, km/h, mm), **Imperial** (°F, mph, in) or **UK** (°C, mph, mm).
The choice applies to both ride cards and hourly forecasts. Inches display to two
decimal places, with trace amounts shown as `<0.01 in`.

Imperial temperature and precipitation limits and the shared UK/Imperial wind
limit are optional overrides. Leave them blank to use your saved metric limits.
For example, 32°F and 89.6°F match the default temperature limits. A zero rain
limit allows dry rides only. Recommendations use metric values before display
rounding, so a rounded value on the screen can appear equal to a limit.

| Preference | Default | A ride is excluded when |
| --- | --- | --- |
| Minimum temperature | 0°C | Temperature is at or below the minimum |
| Maximum temperature | 32°C | Temperature exceeds the maximum |
| Hourly precipitation | 2 mm | Precipitation reaches the limit. Zero allows dry hours only |
| Wind speed | 35 km/h | Wind reaches the limit |

The plugin compares rounded temperatures and wind speeds. It suggests a
jacket for lighter precipitation and extra time for headwinds from 20 km/h.
Missing required data or a model update older than 12 hours suppresses
advice at render time.

## Development

Run `node --test test/*.cjs` for the forecast checks. Run `ruby test/locations.rb`
with the Liquid and Minitest gems installed to verify the polling URLs. With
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

## Time zone data

Shared Liquid includes the `tzlookup` function from
[@photostructure/tz-lookup 11.8.0](https://www.npmjs.com/package/@photostructure/tz-lookup/v/11.8.0)
under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), with the
CommonJS export removed. It uses approximate boundaries from
[Timezone Boundary Builder](https://github.com/evansiroky/timezone-boundary-builder)
based on [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
No separate time zone request leaves the renderer.
