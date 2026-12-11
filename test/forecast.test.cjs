const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync(require.resolve('../src/shared.liquid'), 'utf8')
const forecast = vm.runInNewContext(source.slice(source.indexOf('function forecast'), source.indexOf('  const bar')) + '\nforecast')

function point(lat, hour, direction = 0, wind = 4, rain = 0, temp = 10) {
  return {
    geometry: { coordinates: [8, lat] },
    properties: {
      meta: { updated_at: '2026-03-29T00:00:00Z' },
      timeseries: [{
        time: '2026-03-29T' + hour + ':00:00Z',
        data: {
          instant: {details: {air_temperature: temp, wind_from_direction: direction, wind_speed: wind}},
          next_1_hours: {details: {precipitation_amount: rain}}
        }
      }]
    }
  }
}
const ride = (home, work, now = '2026-03-29T00:10Z', times = ['07:30','17:30'], zone = 'Europe/Zurich') =>
  forecast(home, work, times, zone, Date.parse(now), 'Saturday,Sunday')

test('spring DST, two distinct locations, northbound and southbound', () => {
  const result = ride(point(47,'05',350), point(48,'15',0,5,0.6,17))
  assert.equal(result.rides[0].wind,'Headwind')
  assert.equal(result.rides[1].wind,'Tailwind')
  assert.equal(result.rides[1].speed,18)
  assert.equal(result.rides[1].temp,17)
  assert.equal(result.mode,'Bike')
  assert.equal(result.reason,'Pack a rain jacket')
})
test('wind sectors include their boundaries', () => {
  for (const [angle, label] of [[45,'Headwind'],[90,'Crosswind'],[135,'Tailwind'],[225,'Tailwind'],[270,'Crosswind'],[315,'Headwind']]) {
    const result = ride(point(47,'05',angle), point(48,'15',90,0))
    assert.equal(result.rides[0].wind,label)
    assert.equal(result.rides[1].wind,'Calm')
  }
})
test('after departure, only the return affects advice', () => {
  const result = ride(point(47,'05',0,5,3), point(48,'15'), '2026-03-29T06:00Z')
  assert.equal(result.rides[0],null)
  assert.equal(result.mode,'Bike')
  assert.equal(result.reason,'Dry forecast')
})
test('next local day after both rides across a DST change', () => {
  const points = [point(47,'05'), point(48,'15')]
  for (const p of points) p.properties.meta.updated_at = '2026-03-28T18:00Z'
  assert.equal(ride(...points,'2026-03-28T19:00Z').day,'Tomorrow')
})
test('fractional zone selects the containing UTC hour', () => {
  assert.equal(ride(point(47,'01'),point(48,'11'),undefined,['07:10','17:10'],'Asia/Kathmandu').rides[1].temp,10)
})
test('heavy precipitation, strong wind, freezing and headwinds', () => {
  for (const [speed,rain,temp,expected] of [[3,2,9,'Train'],[10,0,8,'Train'],[2,0,-1,'Train'],[6,0,9,'Bike']]) {
    assert.equal(ride(point(47,'05',0,speed,rain,temp),point(48,'15')).mode,expected)
  }
})
test('reject missing, stale or invalid forecasts and times', () => {
  const work = point(48,'15')
  assert.throws(()=>ride(null,work),/unavailable/)
  assert.throws(()=>ride(point(47,'04'),work),/unavailable/)
  assert.throws(()=>ride(point(47,'05',0,4,null),work),/unavailable/)
  assert.throws(()=>ride(point(47,'05'),work,'2026-03-29T12:10Z'),/out of date/)
  assert.throws(()=>ride(point(47,'05'),work,undefined,['7','17:30']),/Check times/)
  assert.throws(()=>ride(point(48,'05'),work),/locations/)
})
test('freezing forecast recommends the train and gives a reason', () => {
  const result = ride(point(47,'05',90,4,0,-1), point(48,'15'))
  assert.equal(result.mode,'Train')
  assert.equal(result.reason,'Freezing conditions')
  assert.equal(result.rides[0].arrow,270)
  assert.equal(result.rides[0].timeline[0].time,'07:00')
})
test('Sunday evening waits for Tuesday evening data when Monday is off', () => {
  const points = [point(47,'05'),point(48,'15')]
  for (const p of points) p.properties.meta.updated_at = '2026-03-29T18:00Z'
  points[0].properties.timeseries[0].time = '2026-03-31T05:00Z'
  const next = () => forecast(...points,['07:30','17:30'],'Europe/Zurich',Date.parse('2026-03-29T19:00Z'),'Tuesday,Wednesday,Friday')
  assert.equal(next().day,'Tuesday')
  assert.equal(next().rides[1].pending,true)
  assert.equal(next().mode,'')
  points[1].properties.timeseries[0].time = '2026-03-31T15:00Z'
  assert.equal(next().mode,'Bike')
})
test('default weekends pick two consecutive dry hours at home, without work data', () => {
  const home = point(47,'06',0,4,1)
  const weekend = () => forecast(home,null,['07:30','17:30'],'Europe/Zurich',Date.parse('2026-03-29T01:00Z'))
  const add = (time,temp=10) => home.properties.timeseries.push(point(47,time,0,4,0,temp).properties.timeseries[0])
  add('08')
  assert.throws(weekend,/two-hour/)
  add('09')
  assert.equal(weekend().headline,'Ride 10:00–12:00')
  assert.equal(weekend().rides[0].arrow,undefined)
  home.properties.timeseries[1].data.instant.details.air_temperature = -3
  assert.equal(weekend().headline,'Skip the ride')
})
test('a Friday evening previews Saturday, unless Saturday is a commute day', () => {
  const home = point(47,'07')
  const work = point(48,'16')
  home.properties.timeseries.push(point(47,'08').properties.timeseries[0])
  for (const p of [home,work]) {
    p.properties.meta.updated_at = '2026-03-27T18:00Z'
    for (const row of p.properties.timeseries) row.time = row.time.replace('29T','28T')
  }
  const next = days => forecast(home,work,['08:30','17:30'],'Europe/Zurich',Date.parse('2026-03-27T20:00Z'),days)
  assert.equal(next('').headline,'Ride 08:00–10:00')
  assert.equal(next('Saturday').labels[0],'To work · 08:30')
})
test('return suggestion compares future departures and ignores an earlier dry slot', () => {
  const work = point(48,'15',0,5,3)
  work.properties.timeseries.push(point(48,'14').properties.timeseries[0], point(48,'16').properties.timeseries[0])
  work.properties.meta.updated_at = '2026-03-29T14:00Z'
  const home = point(47,'05')
  home.properties.meta.updated_at = work.properties.meta.updated_at
  const result = ride(home,work,'2026-03-29T14:50Z')
  assert.equal(result.headline,'Ride at 18:30')
  assert.equal(result.rides[1].rain,3)
  assert.equal(result.rides[0].rain,0)
})
