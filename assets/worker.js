// ABOUTME: Builds the landscape off the main thread so the page stays responsive.
// ABOUTME: One builder goes through the steps, and helpers take the parts that can run side by side.
import { rawLand, waterways, carveLand, surface, patchJob, terraceRows, joinPatch, cloudDrape, plantWorld, buildCloudNoise } from './world.js'

const JOBS = {
  raw: ({ size, from, to }) => rawLand(size, from, to),
  normal: ({ h, n }) => surface(h, n),
  terraces: terraceRows,
  clouds: () => buildCloudNoise()
}
const buffersOf = (made) => (ArrayBuffer.isView(made) ? [made.buffer] : Object.values(made).filter(ArrayBuffer.isView).map((v) => v.buffer))

/** A helper answers each job in the order it comes. */
function help(port) {
  port.onmessage = ({ data: { name, job } }) => { const made = JOBS[name](job); port.postMessage(made, buffersOf(made)) }
}
/** The builder's side: `ask` sends a job and promises its result. */
function helper(port) {
  const waiting = []
  port.onmessage = ({ data }) => waiting.shift()(data)
  return { ask: (name, job, give = []) => new Promise((resolve) => { waiting.push(resolve); port.postMessage({ name, job }, give) }) }
}

let posts = 0, counted
const known = new Promise((resolve) => { counted = resolve })
const share = (total, i, count) => Math.round(total * i / count)

async function build({ ports, ...options }) {
  const { size, patch: m } = options, helpers = ports.map(helper), count = helpers.length
  const parts = Promise.all(helpers.map((one, i) => one.ask('raw', { size, from: share(size, i, count), to: share(size, i + 1, count) })))
  const clouds = helpers[0].ask('clouds')
  const water = waterways(size), raw = new Float32Array(size * size);
  (await parts).forEach((rows, i) => raw.set(rows, share(size, i, count) * size))
  const land = carveLand({ ...options, raw, water })

  // One helper makes the normals of the wide ground. The others and the builder share the fine ground of the terraces.
  const [first, ...others] = helpers, h = land.h.slice(), pieces = others.length + 1
  const piece = (i) => patchJob(land, share(m, i, pieces), share(m, i + 1, pieces))
  const wide = first.ask('normal', { h, n: size }, [h.buffer])
  const rows = others.map((one, i) => { const job = piece(i); return one.ask('terraces', job, [job.h.buffer, job.mask.buffer, job.farmed.buffer]) })
  const drape = cloudDrape(land.h, size), last = terraceRows(piece(others.length))
  const plant = plantWorld(land, { normal: await wide, patch: joinPatch([...await Promise.all(rows), last]), drape })

  // The newest number of posts counts if it is here by now. The land does not wait for the diary.
  await new Promise((resolve) => setTimeout(resolve))
  await known
  const { groundAt, heightAt, river, trail, farmed, riverLines, fbm, patch: { heightAt: _, subject, ...patch }, ...world } = plant(posts)
  const made = { world: { ...world, patch }, clouds: await clouds }
  postMessage(made, [...buffersOf(world), ...buffersOf(patch), world.drape.data.buffer, made.clouds.data.buffer])
}

onmessage = ({ data }) => {
  if (data.posts) { posts = data.posts; counted() }
  else if (data.port) help(data.port)
  // Thrown again outside the promise, so the page hears of it.
  else build(data).catch((error) => setTimeout(() => { throw error }))
}
