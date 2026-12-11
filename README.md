# Bike or Train?

Compare the ride to work with the ride home. All four layouts show a fixed example.
The advice is illustrative. No live forecasts or location requests yet.

## Preview

Install [trmnlp](https://github.com/usetrmnl/trmnlp) and run these commands from the repository root.

```sh
trmnlp lint
trmnlp serve
```

Open [the local preview](http://localhost:4567). Check that both departure times and
the sample label fit in every layout. Check monochrome and color devices.

## Template conventions

Follow the [Framework v3 guide](https://trmnl.com/framework/docs/3.4/v3_upgrade_guide)
and [TRMNL template guidance](https://github.com/usetrmnl/trmnl-agent-skills).
Use framework classes, keep the layout and title bar as siblings, and let TRMNL supply
the view wrapper. Shared Liquid runs before each layout. The settings follow the
latest framework release. Recheck all four views after upgrades.

## First live version

Choose a forecast provider that permits commercial use. Use local departure times
for both legs, reverse the commute bearing for the trip home, and show when the
forecast was updated. Replace the sample advice with a computed recommendation.
If data is missing or stale, show that explicitly and suppress the recommendation.
