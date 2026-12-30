// ABOUTME: Builds the landscape off the main thread so the page stays responsive.
import { buildWorld, buildCloudNoise } from './world.js'

onmessage = ({ data }) => {
  const { n, h, normal, mask, patch, lanterns, houses, sacred, woods, life, signs, trees, canopy, drape } = buildWorld(data)
  const { heightAt, subject, ...fields } = patch
  const clouds = buildCloudNoise()
  postMessage({ world: { n, h, normal, mask, patch: fields, lanterns, houses, sacred, woods, life, signs, trees, canopy, drape }, clouds }, [
    h.buffer, normal.buffer, mask.buffer, trees.buffer, canopy.buffer, drape.data.buffer, clouds.data.buffer,
    fields.h.buffer, fields.normal.buffer, fields.mask.buffer, fields.paint.buffer, fields.plot.buffer
  ])
}
