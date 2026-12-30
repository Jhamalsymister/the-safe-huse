// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Authentic chest-mounted bodycam optical post-processing shader:
// Barrel fisheye distortion, subtle edge chromatic aberration, cool/olive tactical grading,
// dynamic muzzle-flash exposure bump, subtle vignette & fine CMOS film grain.
const BodycamShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFisheye: { value: 0.24 },
    uExposureFlash: { value: 0.0 },
    uDamage: { value: 0.0 },
    uChroma: { value: 0.0028 },
    uAspect: { value: 1.77 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFisheye;
    uniform float uExposureFlash;
    uniform float uDamage;
    uniform float uChroma;
    uniform float uAspect;
    varying vec2 vUv;

    float rand2(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec2 barrelDistort(vec2 uv, float k) {
      vec2 p = uv * 2.0 - 1.0;
      p.x *= uAspect;
      float r2 = dot(p, p);
      // Slight scale compensation so corners remain clean
      float scale = 1.0 / (1.0 + k * 0.42);
      p *= (1.0 + k * r2 * 0.19) * scale;
      p.x /= uAspect;
      return p * 0.5 + 0.5;
    }

    void main() {
      vec2 uv = barrelDistort(vUv, uFisheye);
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.02, 0.025, 0.028, 1.0);
        return;
      }

      vec2 centered = uv - 0.5;
      float dist = length(centered);

      // Radial chromatic aberration near wide-angle edges
      vec2 caOffset = centered * uChroma * (0.6 + dist * 2.6) * (1.0 + uDamage * 2.5);
      float r = texture2D(tDiffuse, clamp(uv + caOffset, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, clamp(uv - caOffset, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Subtle bodycam contrast + cool/olive desaturated film response
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.86);
      col *= vec3(0.97, 1.01, 0.985);
      col = pow(max(col, vec3(0.0)), vec3(0.96));
      col = (col - 0.5) * 1.06 + 0.5;

      // Dynamic muzzle flash / explosion exposure pump
      col += uExposureFlash * vec3(0.18, 0.15, 0.11);

      // Subtle damage desaturation + crimson edge bleed
      float vigDmg = smoothstep(0.28, 0.78, dist) * uDamage;
      col = mix(col, vec3(col.r * 1.15 + 0.18, col.g * 0.45, col.b * 0.4), vigDmg * 0.65);

      // Sensor grain
      float grain = (rand2(vUv * 420.0 + fract(uTime * 13.7)) - 0.5) * 0.032;
      col += grain;

      // Optical lens corner vignette
      float vig = smoothstep(0.84, 0.34, dist);
      col *= mix(0.66, 1.0, vig);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class BodycamPostProcessor {
  private composer: EffectComposer | null = null;
  private pass: ShaderPass | null = null;
  private enabled = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    isSoftwareGl: boolean,
  ) {
    if (isSoftwareGl) {
      // Skip multi-pass post-processing on software WebGL for responsive rendering
      this.enabled = false;
      return;
    }
    this.enabled = true;
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass(BodycamShader);
    this.composer.addPass(this.pass);
    this.setSize(window.innerWidth, window.innerHeight);
  }

  setSize(width: number, height: number) {
    if (!this.composer || !this.pass) return;
    this.composer.setSize(width, height);
    this.pass.uniforms.uAspect.value = Math.max(0.5, width / Math.max(1, height));
  }

  update(time: number, fisheye: number, exposureFlash: number, damage: number) {
    if (!this.pass) return;
    this.pass.uniforms.uTime.value = time;
    this.pass.uniforms.uFisheye.value = fisheye * 0.34;
    this.pass.uniforms.uExposureFlash.value = exposureFlash;
    this.pass.uniforms.uDamage.value = damage;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.enabled && this.composer) {
      this.composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  dispose() {
    this.composer?.dispose();
  }
}
