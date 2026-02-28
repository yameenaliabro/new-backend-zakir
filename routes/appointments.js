const express = require("express");
const router = express.Router();
const { body, validationResult } = require("express-validator");
const Appointment = require("../models/Appointment");
const Patient = require("../models/Patient");
const { auth, authorize } = require("../middleware/auth");

// @route   GET /api/appointments
// @desc    Get all appointments
// @access  Private
router.get("/", auth, async (req, res) => {
  try {
    let query = {};

    // Doctors see only their appointments
    if (req.user.role === "doctor") {
      query.doctorId = req.user._id;
    }

    // Patients see only their appointments (if patient role exists)
    if (req.user.role === "patient") {
      // This would need patient-user linking
    }

    const appointments = await Appointment.find(query)
      .populate("patientId", "name age gender contact")
      .populate("doctorId", "name email")
      .sort({ date: -1, time: -1 });

    res.json(appointments);
  } catch (error) {
    console.error("Get appointments error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   GET /api/appointments/:id
// @desc    Get appointment by ID
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate("patientId", "name age gender contact")
      .populate("doctorId", "name email");

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    res.json(appointment);
  } catch (error) {
    console.error("Get appointment error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   POST /api/appointments
// @desc    Create a new appointment
// @access  Private (Admin, Doctor, Receptionist)
router.post(
  "/",
  [
    auth,
    authorize("admin", "doctor", "receptionist"),
    body("patientId").notEmpty().withMessage("Patient ID is required"),
    body("doctorId").notEmpty().withMessage("Doctor ID is required"),
    body("date").notEmpty().withMessage("Date is required"),
    body("time").notEmpty().withMessage("Time is required"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { patientId, doctorId, date, time, notes } = req.body;

      // Check if patient exists
      const patient = await Patient.findById(patientId);
      if (!patient) {
        return res.status(404).json({ message: "Patient not found" });
      }

      const appointment = new Appointment({
        patientId,
        doctorId: doctorId || req.user._id,
        date,
        time,
        notes,
        status: "pending",
      });

      await appointment.save();
      await appointment.populate("patientId", "name age gender contact");
      await appointment.populate("doctorId", "name email");

      res.status(201).json(appointment);
    } catch (error) {
      console.error("Create appointment error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   PUT /api/appointments/:id
// @desc    Update appointment
// @access  Private
router.put(
  "/:id",
  [
    auth,
    body("status")
      .optional()
      .isIn(["pending", "confirmed", "completed", "cancelled"]),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const appointment = await Appointment.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true, runValidators: true }
      )
        .populate("patientId", "name age gender contact")
        .populate("doctorId", "name email");

      if (!appointment) {
        return res.status(404).json({ message: "Appointment not found" });
      }

      res.json(appointment);
    } catch (error) {
      console.error("Update appointment error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   DELETE /api/appointments/:id
// @desc    Cancel/Delete appointment
// @access  Private
router.delete("/:id", auth, async (req, res) => {
  try {
    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      { status: "cancelled" },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    res.json({ message: "Appointment cancelled successfully", appointment });
  } catch (error) {
    console.error("Cancel appointment error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
