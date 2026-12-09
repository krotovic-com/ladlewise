/** Appliance kinds with their own label and icon; anything else is "other". */
export const APPLIANCE_TYPES = [
  "oven",
  "hob",
  "microwave",
  "air_fryer",
  "steam_oven",
  "multicooker",
  "slow_cooker",
  "blender",
  "food_processor",
  "stand_mixer",
  "grill",
  "other",
] as const;
export type ApplianceType = (typeof APPLIANCE_TYPES)[number];

export type EquipmentView = {
  id: string;
  applianceType: ApplianceType;
  /** Own name for "other" appliances. */
  label: string;
  brand: string;
  model: string;
  features: string[];
  maxTempC: number | null;
  notes: string;
  source: "ai" | "user";
};

export type EquipmentInput = Omit<EquipmentView, "id" | "source">;
