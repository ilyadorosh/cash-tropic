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
    setExpanded(!window.matchMedia("(max-width: 900px)").matches);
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

  return (
    <aside className={`ui ${styles.panel}`} aria-label="Shared world packet">
      <div className={styles.header}>
        <b>{sample ? `Your ${sample.metrics.phase} field` : "Your Sim City"}</b>
        <div className={styles.actions}>
          {city && (
            <button
              type="button"
              className="ui-btn ui-go"
              title="G"
              onClick={() =>
                window.dispatchEvent(new KeyboardEvent("keydown", { key: "g" }))
              }
            >
              Go there
            </button>
          )}
          <button
            type="button"
            className="ui-btn"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls="world-packet-details"
            aria-label={expanded ? "Less" : "More"}
          >
            {expanded ? "−" : "+"}
          </button>
          <button
            type="button"
            className="ui-btn"
            onClick={clear}
            aria-label="Remove it"
          >
            ×
          </button>
        </div>
      </div>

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
                <span>Roads</span>
                <strong>{city.map.roads.length}</strong>
              </div>
              <div>
                <span>Buildings</span>
                <strong>{city.buildings.length}</strong>
              </div>
              <div>
                <span>Zones</span>
                <strong>{city.map.zones.length}</strong>
              </div>
            </div>
          ) : null}

          <div className={styles.excavated}>
            {sample ? `${sample.excavated} cells dug. ` : ""}
            {city ? `${city.map.name}, east of the cyan gate.` : ""}
          </div>

          <div className={styles.links}>
            <Link href="/game?mode=field" className={styles.link}>
              Dig Lab
            </Link>
            <Link href="/game?mode=simcity" className={styles.link}>
              Edit the city
            </Link>
            <a
              href="/Black%20Hole%20Slingshot.html"
              target="_blank"
              rel="noreferrer"
              className={styles.link}
            >
              Black Hole Slingshot
            </a>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
