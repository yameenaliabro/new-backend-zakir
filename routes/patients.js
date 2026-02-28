const express = require("express");
const router = express.Router();
const { body, validationResult } = require("express-validator");
const Patient = require("../models/Patient");
const { auth, authorize } = require("../middleware/auth");

// @route   GET /api/patients
// @desc    Get all patients
// @access  Private (Admin, Doctor, Receptionist)
router.get(
  "/",
  auth,
  authorize("admin", "doctor", "receptionist"),
  async (req, res) => {
    try {
      const patients = await Patient.find()
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 });
      res.json(patients);
    } catch (error) {
      console.error("Get patients error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   GET /api/patients/:id
// @desc    Get patient by ID
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id).populate(
      "createdBy",
      "name email"
    );

    if (!patient) {
      return res.status(404).json({ message: "Patient not found" });
    }

    res.json(patient);
  } catch (error) {
    console.error("Get patient error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   POST /api/patients
// @desc    Create a new patient
// @access  Private (Admin, Doctor, Receptionist)
router.post(
  "/",
  [
    auth,
    authorize("admin", "doctor", "receptionist"),
    body("name").trim().notEmpty().withMessage("Name is required"),
    body("age").isInt({ min: 0 }).withMessage("Age must be a positive number"),
    body("gender")
      .isIn(["male", "female", "other"])
      .withMessage("Invalid gender"),
    body("contact").trim().notEmpty().withMessage("Contact is required"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const patient = new Patient({
        ...req.body,
        createdBy: req.user._id,
      });

      await patient.save();
      await patient.populate("createdBy", "name email");

      res.status(201).json(patient);
    } catch (error) {
      console.error("Create patient error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   PUT /api/patients/:id
// @desc    Update patient
// @access  Private (Admin, Doctor, Receptionist)
router.put(
  "/:id",
  [
    auth,
    authorize("admin", "doctor", "receptionist"),
    body("name").optional().trim().notEmpty(),
    body("age").optional().isInt({ min: 0 }),
    body("gender").optional().isIn(["male", "female", "other"]),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const patient = await Patient.findByIdAndUpdate(req.params.id, req.body, {
        new: true,
        runValidators: true,
      }).populate("createdBy", "name email");

      if (!patient) {
        return res.status(404).json({ message: "Patient not found" });
      }

      res.json(patient);
    } catch (error) {
      console.error("Update patient error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   DELETE /api/patients/:id
// @desc    Delete patient
// @access  Private (Admin)
router.delete("/:id", auth, authorize("admin"), async (req, res) => {
  try {
    const patient = await Patient.findByIdAndDelete(req.params.id);

    if (!patient) {
      return res.status(404).json({ message: "Patient not found" });
    }

    res.json({ message: "Patient deleted successfully" });
  } catch (error) {
    console.error("Delete patient error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
