"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import styles from "./coreSample.module.scss";
import {
  parseWorldPacket,
  WORLD_PACKET_KEY,
  type WorldPacket,
} from "./cityWorld";
import {
  FIELD_SAMPLE_KEY,
  getFieldHeight,
  parseFieldSample,
  type FieldSample,
} from "./fieldModel";

export default function CoreSamplePanel() {
  const [packet, setPacket] = useState<WorldPacket | null>(null);
  const [legacySample, setLegacySample] = useState<FieldSample | null>(null);
  const [expanded, setExpanded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sample = packet?.field ?? legacySample;
  const city = packet?.city;

  useEffect(() => {
    setPacket(parseWorldPacket(window.localStorage.getItem(WORLD_PACKET_KEY)));
    setLegacySample(
      parseFieldSample(window.localStorage.getItem(FIELD_SAMPLE_KEY)),
    );
    setExpanded(!window.matchMedia("(max-width: 780px)").matches);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!expanded || !sample || !canvas) return;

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
  }, [expanded, sample]);

  if (!packet && !sample) return null;

  const clear = () => {
    window.localStorage.removeItem(WORLD_PACKET_KEY);
    window.localStorage.removeItem(FIELD_SAMPLE_KEY);
    setPacket(null);
    setLegacySample(null);
  };

  const compactSummary =
    sample && city
      ? `${city.map.roads.length} ROADS · ${city.buildings.length} BUILDINGS · G ENTER CITY`
      : sample
        ? `${sample.excavated} EXCAVATED · LOCAL FIELD`
        : city
          ? `${city.map.roads.length} ROADS · ${city.buildings.length} BUILDINGS · G ENTER CITY`
          : "LOCAL WORLD LAB";

  return (
    <aside
      className={expanded ? styles.panel : `${styles.panel} ${styles.compact}`}
      aria-label="Shared world packet"
    >
      <div className={styles.header}>
        <div>
          <span>WORLD PACKET // MAIN 3D</span>
          <strong>
            {sample
              ? `${sample.metrics.phase.toUpperCase()} FIELD`
              : city
                ? "SIMCITY WORLD READY"
                : "WORLD LAB"}
          </strong>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls="world-packet-details"
            aria-label={
              expanded ? "Collapse world packet" : "Expand world packet"
            }
          >
            {expanded ? "−" : "+"}
          </button>
          <button type="button" onClick={clear} aria-label="Clear world packet">
            ×
          </button>
        </div>
      </div>

      {!expanded ? (
        <div className={styles.compactSummary}>{compactSummary}</div>
      ) : null}

      {expanded ? (
        <div id="world-packet-details" className={styles.details}>
          {sample ? <canvas ref={canvasRef} className={styles.canvas} /> : null}

          {sample ? (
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
          ) : city ? (
            <div className={styles.metrics}>
              <div>
                <span>ROADS</span>
                <strong>{city.map.roads.length}</strong>
              </div>
              <div>
                <span>BUILDINGS</span>
                <strong>{city.buildings.length}</strong>
              </div>
              <div>
                <span>ZONES</span>
                <strong>{city.map.zones.length}</strong>
              </div>
              <div>
                <span>SOURCE</span>
                <strong>LOCAL</strong>
              </div>
            </div>
          ) : null}

          <div className={styles.excavated}>
            {sample && city
              ? `${city.map.roads.length} ROADS // ${city.buildings.length} BUILDINGS // PRESS G TO ENTER`
              : sample
                ? `${sample.excavated} EXCAVATED CELLS // LOCAL FIELD`
                : city
                  ? `${city.map.name} // DRIVE +X OR PRESS G`
                  : "LOCAL WORLD LAB"}
          </div>

          <div className={styles.links}>
            <Link href="/game?mode=field" className={styles.link}>
              DIG LAB →
            </Link>
            <Link href="/game?mode=simcity" className={styles.link}>
              EDIT SIM CITY →
            </Link>
            <a
              href="/Black%20Hole%20Slingshot.html"
              target="_blank"
              rel="noreferrer"
              className={styles.link}
            >
              BLACK HOLE SLINGSHOT ↗
            </a>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
