
import mongoose from "mongoose";
import Estate from "../models/Estate.js";

const VALID_STAGES = ["land", "foundation", "completed"];
const VALID_PLOT_IDS = new Set(
  Array.from({ length: 48 }, (_, index) =>
    `P-${String(index + 1).padStart(3, "0")}`
  )
);

export async function updateEstatePlotAllocations(req, res, next) {
  try {
    const { id, stage } = req.params;
    const { allocations } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid estate ID.",
      });
    }

    if (!VALID_STAGES.includes(stage)) {
      return res.status(400).json({
        success: false,
        message: "Invalid estate development stage.",
      });
    }

    if (
      !allocations ||
      typeof allocations !== "object" ||
      Array.isArray(allocations)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid plot allocation object is required.",
      });
    }

    const cleanAllocations = {};

    for (const [plotId, allocated] of Object.entries(allocations)) {
      if (!VALID_PLOT_IDS.has(plotId) || typeof allocated !== "boolean") {
        return res.status(400).json({
          success: false,
          message: `Invalid allocation entry: ${plotId}.`,
        });
      }

      // Store only allocated plots. Missing entries are available.
      if (allocated) {
        cleanAllocations[plotId] = true;
      }
    }

    const estate = await Estate.findById(id);

    if (!estate) {
      return res.status(404).json({
        success: false,
        message: "Estate not found.",
      });
    }

    if (!estate.plotAllocations) {
      estate.plotAllocations = {
        land: {},
        foundation: {},
        completed: {},
      };
    }

    estate.plotAllocations[stage] = cleanAllocations;
    estate.markModified("plotAllocations");

    await estate.save();

    return res.status(200).json({
      success: true,
      message: "Plot allocations saved successfully.",
      data: {
        estateId: estate._id,
        stage,
        allocations: cleanAllocations,
      },
    });
  } catch (error) {
    next(error);
  }
}
