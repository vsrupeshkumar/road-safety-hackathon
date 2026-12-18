const url =
  'https://api.open-meteo.com/v1/forecast?latitude=20.29&longitude=85.82&current=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=Asia%2FKolkata'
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
  const at = Date.parse(`${time}+05:30`)
  if (
    ![at, temp, rain, code, wind].every(Number.isFinite) ||
    rain < 0 ||
    wind < 0 ||
    at > Date.now() + 900000
  )
    throw Error('Invalid weather')
  return { at, temp, rain, code, wind }
}
