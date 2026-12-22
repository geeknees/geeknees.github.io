// ABOUTME: Builds the landscape off the main thread so the page stays responsive.
import { buildWorld, buildCloudNoise } from './world.js'

onmessage = ({ data }) => {
  const { heightAt, fbm, ...world } = buildWorld(data)
  const clouds = buildCloudNoise()
  postMessage({ world, clouds }, [
    world.h.buffer, world.normal.buffer, world.mask.buffer, world.paint.buffer, world.trees.buffer, clouds.data.buffer
  ])
}
