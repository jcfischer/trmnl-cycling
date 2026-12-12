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

function winterWeekend(lat = 47.3769, lon = 8.5417, zone = 'Europe/Zurich') {
  const home = point(lat,'07')
  home.geometry.coordinates[0] = lon
  home.properties.meta.updated_at = '2026-12-12T04:00Z'
  home.properties.timeseries = Array.from({length: 12}, (_,i) => {
    const row = point(lat,'00',0,12-i).properties.timeseries[0]
    row.time = new Date(Date.UTC(2026,11,12,6+i)).toISOString()
    return row
  })
  return forecast(home,null,['07:30','17:30'],zone,Date.parse('2026-12-12T05:00Z'))
}

test('Zürich winter ride ends before sunset even with calmer evening winds', () => {
  const result = winterWeekend()
  assert.equal(result.headline,'Ride 14:00–16:00')
  const hours = result.hours.map(row => row.start)
  assert.equal(new Set(hours).size,hours.length)
  assert.ok(hours.length >= 4)
  assert.ok(hours.every((t,i) => !i || t-hours[i-1] === 3600000))
  assert.ok(result.rides.every(r => hours.includes(r.start)))
})
test('polar night yields no ride and southern summer permits the last window', () => {
  assert.equal(winterWeekend(69.65,18.96,'Europe/Oslo').mode,'')
  assert.equal(winterWeekend(-70,10,'UTC').headline,'Ride 16:00–18:00')
})
test('a dry hour before Zürich sunrise cannot start the ride', () => {
  const home = point(47.38,'07')
  home.properties.meta.updated_at = '2026-12-12T05:00Z'
  home.properties.timeseries = [7,8,9].map(hour => {
    const row = point(47.38,'00',0,hour-6).properties.timeseries[0]
    row.time = new Date(Date.UTC(2026,11,12,hour)).toISOString()
    return row
  })
  const result = forecast(home,null,['07:30','17:30'],'Europe/Zurich',Date.parse('2026-12-12T06:00Z'))
  assert.equal(result.headline,'Ride 09:00–11:00')
})

test('home coordinates resolve local departure hours and manual override wins', () => {
  function run(lat,lon,offset,override = '') {
    const slot = hour => String(hour-offset).padStart(2,'0')
    const home = point(lat,slot(8))
    home.geometry.coordinates[0] = lon
    return forecast(home,point(lat+1,slot(16)),['08:30','16:30'],override,
      Date.parse('2026-03-29T00:10Z'),'Sunday')
  }
  const singapore = run(1.3521,103.8198,8)
  assert.equal(singapore.zone,'Asia/Singapore')
  assert.equal(singapore.rides[0].time,'08:00')
  assert.equal(run(25.2048,55.2708,4).zone,'Asia/Dubai')
  assert.equal(run(1.3521,103.8198,4,'Asia/Dubai').zone,'Asia/Dubai')
  assert.throws(()=>run(1.3521,103.8198,8,'Unknown/Zone'),/home time zone/)
})

test('personal thresholds apply to both commute legs and preserve zero rain', () => {
  const run = (prefs,temp=20,rain=0) => forecast(point(47,'05'),point(48,'15',90,5,rain,temp),
    ['07:30','17:30'],'Europe/Zurich',Date.parse('2026-03-29T00:10Z'),'Sunday',prefs)
  assert.equal(run({},32).mode,'Bike')
  assert.equal(run({},33).reason,'Too hot')
  assert.equal(run({maxTemp:19}).mode,'Train')
  assert.equal(run({minTemp:10}).reason,'Too cold')
  assert.equal(run({maxWind:18}).reason,'Strong winds')
  assert.equal(run({maxRain:0}).mode,'Bike')
  assert.equal(run({maxRain:0},20,0.1).reason,'Too much rain')
  assert.equal(run({maxRain:3},20,2).mode,'Bike')
  assert.throws(()=>run({maxTemp:10,minTemp:10}),/ride settings/)
  assert.throws(()=>run({duration:1.5}),/ride settings/)
})

test('recreational rides check every hour, including the middle of a longer ride', () => {
  const home = point(47,'08')
  home.properties.timeseries = ['08','09','10','11'].map(t=>point(47,t).properties.timeseries[0])
  const run = duration => forecast(home,null,['07:30','17:30'],'Europe/Zurich',Date.parse('2026-03-29T00:10Z'),'',{duration})
  assert.equal(run(1).rides.length,1)
  assert.equal(run(4).headline,'Ride 10:00–14:00')
  home.properties.timeseries[1].data.next_1_hours.details.precipitation_amount=3
  assert.equal(run(4).reason,'Heavy precipitation')
  assert.equal(run(3).mode,'')
  assert.equal(run(2).headline,'Ride 12:00–14:00')
})

const weatherUnits = vm.runInNewContext(source.slice(source.indexOf('function weatherUnits'), source.indexOf('  const bar')) + '\nweatherUnits')

test('weather labels cover metric fallback, UK and imperial including trace rain', () => {
  const labels = units => {
    const u = weatherUnits({units})
    return [u.temperature(-5),u.wind(35),u.rain(1)]
  }
  assert.deepEqual(labels(),['-5°C','35 km/h','1 mm'])
  assert.deepEqual(labels('uk'),['-5°C','22 mph','1 mm'])
  assert.deepEqual(labels('imperial'),['23°F','22 mph','0.04 in'])
  const {rain} = weatherUnits({units:'imperial'})
  assert.equal(rain(0),'0 in')
  assert.equal(rain(0.1),'<0.01 in')
  assert.equal(rain(25.4),'1.00 in')
})

test('switching display preserves custom metric limits and ignores inactive overrides', () => {
  const fields = {minTemp:'2', maxTemp:'30', maxWind:'28', maxRain:'0.4', duration:'3'}
  for (const units of ['metric','uk','imperial']) {
    const {prefs} = weatherUnits({...fields,units,minF:'',windMph:' '})
    assert.deepEqual({...prefs},{minTemp:2,maxTemp:30,maxWind:28,maxRain:0.4,duration:3})
  }
  const uk = weatherUnits({...fields,units:'uk',windMph:'20',minF:'0',rainIn:'0'})
  assert.equal(uk.prefs.maxWind,32.18688)
  assert.equal(uk.prefs.minTemp,2)
  assert.equal(uk.prefs.maxRain,0.4)
})

test('imperial overrides respect inclusive and exclusive metric boundaries', () => {
  const {prefs} = weatherUnits({units:'imperial',minF:'32',maxF:'89.6',rainIn:'0.05',windMph:'10'})
  assert.deepEqual({...prefs},{minTemp:0,maxTemp:32,maxRain:1.27,maxWind:16.09344})
  const mode = (temp,rain=0,wind=4) => forecast(point(47,'05',0,wind,rain,temp),point(48,'15'),
    ['07:30','17:30'],'Europe/Zurich',Date.parse('2026-03-29T00:10Z'),'Sunday',prefs).mode
  assert.equal(mode(32),'Bike')
  assert.equal(mode(33),'Train')
  assert.equal(mode(0),'Train')
  assert.equal(mode(10,1.27),'Train')
  assert.equal(mode(10,0,5),'Train')
  assert.equal(weatherUnits({units:'imperial',rainIn:'0',maxRain:'2'}).prefs.maxRain,0)
})
