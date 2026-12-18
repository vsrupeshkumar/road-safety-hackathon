const url =
  'https://api.open-meteo.com/v1/forecast?latitude=20.29&longitude=85.82&current=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=Asia%2FKolkata'

export function validWeather(value) {
  return (
    Number.isSafeInteger(value?.at) &&
    value.at > 0 &&
    value.at <= Date.now() + 900000 &&
    Number.isFinite(value.temp) &&
    Number.isFinite(value.rain) &&
    value.rain >= 0 &&
    Number.isFinite(value.wind) &&
    value.wind >= 0 &&
    Number.isInteger(value.code) &&
    value.code >= 0 &&
    value.code <= 99
  )
}

export async function cityWeather(request = fetch, signal = AbortSignal.timeout(5500)) {
  const response = await request(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw Error('Provider unavailable')
  const { current } = await response.json()
  const {
    time,
    temperature_2m: temp,
    precipitation: rain,
    weather_code: code,
    wind_speed_10m: wind,
  } = current
  // Open-Meteo supplies the requested local time to minute precision. Reject dates
  // that Date.parse silently rolls forward, such as February 30.
  const local = Date.parse(`${time}Z`)
  if (!Number.isFinite(local) || new Date(local).toISOString().slice(0, 16) !== time)
    throw Error('Invalid weather time')
  const reading = { at: local - 330 * 60000, temp, rain, code, wind }
  if (!validWeather(reading)) throw Error('Invalid weather')
  return reading
}
