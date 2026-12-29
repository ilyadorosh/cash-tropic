"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import styles from "./coreSample.module.scss";
import {
  FIELD_SAMPLE_KEY,
  getFieldHeight,
  parseFieldSample,
  type FieldSample,
} from "./fieldModel";

export default function CoreSamplePanel() {
  const [sample, setSample] = useState<FieldSample | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setSample(parseFieldSample(window.localStorage.getItem(FIELD_SAMPLE_KEY)));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!sample || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
      });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(4.2, 3.4, 5.2);
    camera.lookAt(0, 0, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    const geometry = new THREE.PlaneGeometry(
      4,
      4,
      sample.size - 1,
      sample.size - 1,
    );
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    for (let index = 0; index < sample.spins.length; index += 1) {
      positions.setY(index, getFieldHeight(sample, index) * 1.5);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: sample.metrics.phase === "disordered" ? 0xff6a45 : 0x1fe3d2,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const terrain = new THREE.Mesh(geometry, material);
    scene.add(terrain);
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const light = new THREE.DirectionalLight(0xffffff, 1.4);
    light.position.set(3, 5, 4);
    scene.add(light);

    const resize = () => {
      const next = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, next.width);
      const nextHeight = Math.max(1, next.height);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
    };
    window.addEventListener("resize", resize);

    let frame = 0;
    const animate = () => {
      terrain.rotation.y += 0.004;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, [sample]);

  if (!sample) return null;

  const clear = () => {
    window.localStorage.removeItem(FIELD_SAMPLE_KEY);
    setSample(null);
  };

  return (
    <aside className={styles.panel} aria-label="Imported field core sample">
      <div className={styles.header}>
        <div>
          <span>CORE SAMPLE // MAIN 3D</span>
          <strong>{sample.metrics.phase.toUpperCase()} FIELD</strong>
        </div>
        <button type="button" onClick={clear} aria-label="Clear core sample">
          ×
        </button>
      </div>
      <canvas ref={canvasRef} className={styles.canvas} />
      <div className={styles.metrics}>
        <div>
          <span>F</span>
          <strong>{sample.metrics.freeEnergy.toFixed(2)}</strong>
        </div>
        <div>
          <span>U</span>
          <strong>{sample.metrics.energy.toFixed(2)}</strong>
        </div>
        <div>
          <span>S</span>
          <strong>{sample.metrics.entropy.toFixed(2)}</strong>
        </div>
        <div>
          <span>T</span>
          <strong>{sample.temperature.toFixed(2)}</strong>
        </div>
      </div>
      <div className={styles.excavated}>
        {sample.excavated} EXCAVATED CELLS // LOCAL SAMPLE
      </div>
      <Link href="/game?mode=field" className={styles.link}>
        RETURN TO DIG LAB →
      </Link>
    </aside>
  );
}
