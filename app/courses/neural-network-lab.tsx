"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./neural-network-lab.module.scss";

type Sample = { x: number; y: number; label: number };
type Model = {
  w1: number[][];
  b1: number[];
  w2: number[];
  b2: number;
};
type Forward = {
  hidden: number[];
  output: number;
  loss: number;
};
type Gradients = Model;

type Trainer = {
  model: Model;
  gradients: Gradients;
  epoch: number;
  loss: number;
  history: number[];
};

const samples: Sample[] = [
  { x: 0, y: 0, label: 0 },
  { x: 0, y: 1, label: 1 },
  { x: 1, y: 0, label: 1 },
  { x: 1, y: 1, label: 0 },
];

const sigmoid = (value: number) => 1 / (1 + Math.exp(-value));
const tanh = (value: number) => Math.tanh(value);
const cloneModel = (model: Model): Model => ({
  w1: model.w1.map((row) => [...row]),
  b1: [...model.b1],
  w2: [...model.w2],
  b2: model.b2,
});

function seededWeights(seed: number): Model {
  let value = seed;
  const random = () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646 - 0.5;
  };
  return {
    w1: Array.from({ length: 2 }, () =>
      Array.from({ length: 4 }, () => random() * 2),
    ),
    b1: Array.from({ length: 4 }, () => random() * 0.3),
    w2: Array.from({ length: 4 }, () => random() * 2),
    b2: random() * 0.3,
  };
}

function forward(model: Model, sample: Sample): Forward {
  const hidden = model.w2.map((_, index) =>
    tanh(
      sample.x * model.w1[0][index] +
        sample.y * model.w1[1][index] +
        model.b1[index],
    ),
  );
  const output = sigmoid(
    hidden.reduce(
      (sum, value, index) => sum + value * model.w2[index],
      model.b2,
    ),
  );
  const clipped = Math.min(1 - 1e-7, Math.max(1e-7, output));
  const loss = -(
    sample.label * Math.log(clipped) +
    (1 - sample.label) * Math.log(1 - clipped)
  );
  return { hidden, output, loss };
}

function zeroGradients(): Gradients {
  return {
    w1: Array.from({ length: 2 }, () => Array(4).fill(0)),
    b1: Array(4).fill(0),
    w2: Array(4).fill(0),
    b2: 0,
  };
}

function initialTrainer(): Trainer {
  const model = seededWeights(42);
  const loss = evaluateLoss(model);
  return {
    model,
    gradients: zeroGradients(),
    epoch: 0,
    loss,
    history: [loss],
  };
}

function evaluateLoss(model: Model) {
  return (
    samples.reduce((sum, sample) => sum + forward(model, sample).loss, 0) /
    samples.length
  );
}

function trainStep(trainer: Trainer, learningRate: number): Trainer {
  const gradients = zeroGradients();

  for (const sample of samples) {
    const prediction = forward(trainer.model, sample);
    const outputDelta = prediction.output - sample.label;
    gradients.b2 += outputDelta;
    prediction.hidden.forEach((hidden, index) => {
      gradients.w2[index] += outputDelta * hidden;
      const hiddenDelta =
        outputDelta * trainer.model.w2[index] * (1 - hidden * hidden);
      gradients.w1[0][index] += hiddenDelta * sample.x;
      gradients.w1[1][index] += hiddenDelta * sample.y;
      gradients.b1[index] += hiddenDelta;
    });
  }

  const model = cloneModel(trainer.model);
  const scale = 1 / samples.length;
  model.w1 = model.w1.map((row, input) =>
    row.map(
      (weight, hidden) =>
        weight - learningRate * gradients.w1[input][hidden] * scale,
    ),
  );
  model.b1 = model.b1.map(
    (bias, hidden) => bias - learningRate * gradients.b1[hidden] * scale,
  );
  model.w2 = model.w2.map(
    (weight, hidden) => weight - learningRate * gradients.w2[hidden] * scale,
  );
  model.b2 -= learningRate * gradients.b2 * scale;

  const loss = evaluateLoss(model);
  return {
    model,
    gradients,
    epoch: trainer.epoch + 1,
    loss,
    history: [...trainer.history, loss].slice(-90),
  };
}

function weightColor(value: number) {
  if (value >= 0) return "#18794e";
  return "#d9485f";
}

function gradientScale(value: number) {
  return Math.min(1, Math.abs(value) * 2.5 + 0.08);
}

export default function NeuralNetworkLab() {
  const [trainer, setTrainer] = useState<Trainer>(initialTrainer);
  const [running, setRunning] = useState(false);
  const [learningRate, setLearningRate] = useState(0.45);
  const [selected, setSelected] = useState(1);
  const [showGradients, setShowGradients] = useState(false);

  const step = useCallback(() => {
    setTrainer((current) => trainStep(current, learningRate));
  }, [learningRate]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(step, 55);
    return () => window.clearInterval(timer);
  }, [running, step]);

  const prediction = useMemo(
    () => forward(trainer.model, samples[selected]),
    [trainer.model, selected],
  );
  const maxHistory = Math.max(...trainer.history, 0.01);
  const historyPath = trainer.history
    .map((loss, index) => {
      const x = (index / Math.max(1, trainer.history.length - 1)) * 300;
      const y = 92 - (loss / maxHistory) * 76;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const reset = () => {
    setRunning(false);
    setTrainer(initialTrainer());
    setSelected(1);
    setShowGradients(false);
  };

  return (
    <section className={styles.lab} aria-labelledby="backprop-lab-title">
      <div className={styles.heroCopy}>
        <div>
          <span className={styles.eyebrow}>Interactive lab 01</span>
          <h2 id="backprop-lab-title">Watch a network learn XOR.</h2>
          <p>
            Pick an example, run a forward pass, then send its error backward
            through every weight. Nothing is prerecorded: every line and number
            comes from the model training in this page.
          </p>
        </div>
        <div className={styles.liveMetric}>
          <small>cross-entropy loss</small>
          <strong>{trainer.loss.toFixed(4)}</strong>
          <span>epoch {trainer.epoch}</span>
        </div>
      </div>

      <div className={styles.workspace}>
        <div className={styles.networkCard}>
          <div className={styles.cardHeading}>
            <div>
              <span className={styles.stepNumber}>01</span>
              <h3>The giant little network</h3>
            </div>
            <button
              className={showGradients ? styles.modeActive : styles.modeButton}
              onClick={() => setShowGradients((value) => !value)}
              type="button"
            >
              {showGradients ? "show weights" : "show gradients"}
            </button>
          </div>

          <svg
            className={styles.network}
            viewBox="0 0 720 410"
            role="img"
            aria-label="A two-layer neural network with live weights"
          >
            <defs>
              <filter id="node-glow">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {trainer.model.w1.map((row, input) =>
              row.map((weight, hidden) => {
                const value = showGradients
                  ? trainer.gradients.w1[input][hidden]
                  : weight;
                const y1 = input === 0 ? 135 : 275;
                const y2 = 75 + hidden * 86;
                return (
                  <line
                    key={`w1-${input}-${hidden}`}
                    x1="110"
                    y1={y1}
                    x2="350"
                    y2={y2}
                    stroke={weightColor(value)}
                    strokeWidth={Math.max(1.5, Math.abs(value) * 5)}
                    opacity={gradientScale(value)}
                  />
                );
              }),
            )}
            {trainer.model.w2.map((weight, hidden) => {
              const value = showGradients
                ? trainer.gradients.w2[hidden]
                : weight;
              return (
                <line
                  key={`w2-${hidden}`}
                  x1="390"
                  y1={75 + hidden * 86}
                  x2="620"
                  y2="205"
                  stroke={weightColor(value)}
                  strokeWidth={Math.max(1.5, Math.abs(value) * 6)}
                  opacity={gradientScale(value)}
                />
              );
            })}

            {[samples[selected].x, samples[selected].y].map((value, index) => (
              <g
                key={`input-${index}`}
                transform={`translate(110 ${index === 0 ? 135 : 275})`}
              >
                <circle className={styles.inputNode} r="31" />
                <text className={styles.nodeValue} textAnchor="middle" y="6">
                  {value}
                </text>
                <text className={styles.nodeLabel} textAnchor="middle" y="52">
                  input {index + 1}
                </text>
              </g>
            ))}

            {prediction.hidden.map((value, index) => (
              <g
                key={`hidden-${index}`}
                transform={`translate(370 ${75 + index * 86})`}
              >
                <circle
                  className={styles.hiddenNode}
                  r="29"
                  style={{ fillOpacity: 0.18 + Math.abs(value) * 0.62 }}
                />
                <text className={styles.nodeValue} textAnchor="middle" y="5">
                  {value.toFixed(2)}
                </text>
                <text className={styles.nodeLabel} textAnchor="middle" y="47">
                  neuron {index + 1}
                </text>
              </g>
            ))}

            <g transform="translate(620 205)">
              <circle
                className={styles.outputGlow}
                r="43"
                filter="url(#node-glow)"
              />
              <circle className={styles.outputNode} r="34" />
              <text className={styles.outputValue} textAnchor="middle" y="7">
                {prediction.output.toFixed(2)}
              </text>
              <text className={styles.nodeLabel} textAnchor="middle" y="58">
                prediction
              </text>
            </g>
          </svg>

          <div className={styles.legend}>
            <span>
              <i className={styles.positive} /> positive weight
            </span>
            <span>
              <i className={styles.negative} /> negative weight
            </span>
            <span>thickness = magnitude</span>
          </div>
        </div>

        <div className={styles.sideStack}>
          <div className={styles.lessonCard}>
            <div className={styles.cardHeading}>
              <div>
                <span className={styles.stepNumber}>02</span>
                <h3>Choose a fact</h3>
              </div>
              <span className={styles.target}>
                target: {samples[selected].label}
              </span>
            </div>
            <div className={styles.sampleGrid}>
              {samples.map((sample, index) => (
                <button
                  type="button"
                  key={`${sample.x}-${sample.y}`}
                  className={
                    index === selected ? styles.sampleActive : styles.sample
                  }
                  onClick={() => setSelected(index)}
                >
                  <span>
                    ({sample.x}, {sample.y})
                  </span>
                  <strong>{sample.label}</strong>
                </button>
              ))}
            </div>
            <p className={styles.explanation}>
              XOR means “different is 1.” A single straight line cannot solve
              it, so the hidden neurons bend the space before the output fires.
            </p>
          </div>

          <div className={styles.lossCard}>
            <div className={styles.cardHeading}>
              <div>
                <span className={styles.stepNumber}>03</span>
                <h3>Follow the error</h3>
              </div>
              <span className={styles.delta}>−∂L/∂w</span>
            </div>
            <svg
              viewBox="0 0 300 105"
              className={styles.lossChart}
              aria-label="Training loss history"
            >
              <line x1="0" y1="94" x2="300" y2="94" />
              <path d={historyPath} />
            </svg>
            <div className={styles.lossNotes}>
              <span>
                too wrong <b>0.69</b>
              </span>
              <span>
                usually useful <b>&lt; 0.05</b>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.controlDeck}>
        <button
          className={styles.trainButton}
          type="button"
          onClick={() => setRunning((value) => !value)}
        >
          {running ? "Pause learning" : "Train continuously"}
        </button>
        <button
          className={styles.stepButton}
          type="button"
          onClick={step}
          disabled={running}
        >
          One backprop step →
        </button>
        <label className={styles.slider}>
          <span>
            learning rate <b>{learningRate.toFixed(2)}</b>
          </span>
          <input
            type="range"
            min="0.05"
            max="1.2"
            step="0.05"
            value={learningRate}
            onChange={(event) => setLearningRate(Number(event.target.value))}
          />
        </label>
        <button className={styles.resetButton} type="button" onClick={reset}>
          ↺ reset network
        </button>
      </div>

      <div className={styles.lessonStrip}>
        <article>
          <span>forward pass</span>
          <strong>1</strong>
          <p>
            Inputs multiply by weights, biases shift them, and activation
            functions decide what moves forward.
          </p>
        </article>
        <article>
          <span>loss</span>
          <strong>2</strong>
          <p>
            The prediction is compared with the target:{" "}
            <b>
              {prediction.output.toFixed(3)} vs {samples[selected].label}
            </b>
            .
          </p>
        </article>
        <article>
          <span>backpropagation</span>
          <strong>3</strong>
          <p>
            The chain rule assigns responsibility to each edge, one layer at a
            time.
          </p>
        </article>
        <article>
          <span>gradient descent</span>
          <strong>4</strong>
          <p>
            Every weight moves a small step opposite its gradient. Press play
            and watch the loss fall.
          </p>
        </article>
      </div>
    </section>
  );
}
