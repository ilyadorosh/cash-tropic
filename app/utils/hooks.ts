import { useEffect, useMemo, useState } from "react";
import { MASKS_READY } from "../masks";
import { useMaskStore } from "../store/mask";
import { useAccessStore, useAppConfig } from "../store";
import { collectModelsWithDefaultModel } from "./model";

export function useAllModels() {
  const accessStore = useAccessStore();
  const configStore = useAppConfig();
  const models = useMemo(() => {
    return collectModelsWithDefaultModel(
      configStore.models,
      [configStore.customModels, accessStore.customModels].join(","),
      accessStore.defaultModel,
    );
  }, [
    accessStore.customModels,
    accessStore.defaultModel,
    configStore.customModels,
    configStore.models,
  ]);

  return models;
}

/** Your own characters first, then ours, as soon as those have arrived. */
export function useAllMasks() {
  const store = useMaskStore();
  const [, setReady] = useState(false);
  useEffect(() => {
    let here = true;
    void MASKS_READY.then(() => here && setReady(true));
    return () => {
      here = false;
    };
  }, []);
  return store.getAll();
}
