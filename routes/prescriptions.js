const express = require("express");
const router = express.Router();
const PDFDocument = require("pdfkit");
const { body, validationResult } = require("express-validator");
const Prescription = require("../models/Prescription");
const Patient = require("../models/Patient");
const User = require("../models/User");
const { auth, authorize } = require("../middleware/auth");

// @route   GET /api/prescriptions
// @desc    Get all prescriptions
// @access  Private
router.get("/", auth, async (req, res) => {
  try {
    let query = {};

    if (req.user.role === "doctor") {
      query.doctorId = req.user._id;
    }

    const prescriptions = await Prescription.find(query)
      .populate("patientId", "name age gender contact")
      .populate("doctorId", "name email")
      .populate("appointmentId")
      .sort({ createdAt: -1 });

    res.json(prescriptions);
  } catch (error) {
    console.error("Get prescriptions error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   GET /api/prescriptions/patient/:patientId
// @desc    Get prescriptions for a patient
// @access  Private
router.get("/patient/:patientId", auth, async (req, res) => {
  try {
    const prescriptions = await Prescription.find({
      patientId: req.params.patientId,
    })
      .populate("doctorId", "name email")
      .populate("appointmentId")
      .sort({ createdAt: -1 });

    res.json(prescriptions);
  } catch (error) {
    console.error("Get patient prescriptions error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   GET /api/prescriptions/:id
// @desc    Get prescription by ID
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const prescription = await Prescription.findById(req.params.id)
      .populate("patientId", "name age gender contact")
      .populate("doctorId", "name email")
      .populate("appointmentId");

    if (!prescription) {
      return res.status(404).json({ message: "Prescription not found" });
    }

    res.json(prescription);
  } catch (error) {
    console.error("Get prescription error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   POST /api/prescriptions
// @desc    Create a new prescription
// @access  Private (Doctor)
router.post(
  "/",
  [
    auth,
    authorize("doctor", "admin"),
    body("patientId").notEmpty().withMessage("Patient ID is required"),
    body("medicines")
      .isArray({ min: 1 })
      .withMessage("At least one medicine is required"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { patientId, appointmentId, medicines, instructions, notes } =
        req.body;

      // Check if patient exists
      const patient = await Patient.findById(patientId);
      if (!patient) {
        return res.status(404).json({ message: "Patient not found" });
      }

      const prescription = new Prescription({
        patientId,
        doctorId: req.user._id,
        appointmentId,
        medicines,
        instructions,
        notes,
      });

      await prescription.save();
      await prescription.populate("patientId", "name age gender contact");
      await prescription.populate("doctorId", "name email");

      res.status(201).json(prescription);
    } catch (error) {
      console.error("Create prescription error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   GET /api/prescriptions/:id/pdf
// @desc    Generate PDF for prescription
// @access  Private
router.get("/:id/pdf", auth, async (req, res) => {
  try {
    const prescription = await Prescription.findById(req.params.id)
      .populate("patientId", "name age gender contact")
      .populate("doctorId", "name email");

    if (!prescription) {
      return res.status(404).json({ message: "Prescription not found" });
    }

    const doc = new PDFDocument();
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=prescription-${prescription._id}.pdf`
    );

    doc.pipe(res);

    // Header
    doc.fontSize(20).text("Zamin Healthcare", { align: "center" });
    doc.fontSize(16).text("Prescription", { align: "center" });
    doc.moveDown();

    // Patient Info
    doc.fontSize(14).text("Patient Information:", { underline: true });
    doc.fontSize(12).text(`Name: ${prescription.patientId.name}`);
    doc.text(
      `Age: ${prescription.patientId.age} | Gender: ${prescription.patientId.gender}`
    );
    doc.text(`Contact: ${prescription.patientId.contact}`);
    doc.moveDown();

    // Doctor Info
    doc.fontSize(14).text("Doctor Information:", { underline: true });
    doc.fontSize(12).text(`Dr. ${prescription.doctorId.name}`);
    doc.text(`Date: ${new Date(prescription.createdAt).toLocaleDateString()}`);
    doc.moveDown();

    // Medicines
    doc.fontSize(14).text("Medicines:", { underline: true });
    doc.moveDown(0.5);

    prescription.medicines.forEach((medicine, index) => {
      doc
        .fontSize(12)
        .text(`${index + 1}. ${medicine.name}`, { continued: false });
      doc.fontSize(10).text(`   Dosage: ${medicine.dosage}`, { indent: 20 });
      doc.text(`   Frequency: ${medicine.frequency}`, { indent: 20 });
      doc.text(`   Duration: ${medicine.duration}`, { indent: 20 });
      doc.moveDown(0.5);
    });

    // Instructions
    if (prescription.instructions) {
      doc.moveDown();
      doc.fontSize(14).text("Instructions:", { underline: true });
      doc.fontSize(12).text(prescription.instructions);
    }

    // Notes
    if (prescription.notes) {
      doc.moveDown();
      doc.fontSize(14).text("Notes:", { underline: true });
      doc.fontSize(12).text(prescription.notes);
    }

    doc.end();
  } catch (error) {
    console.error("Generate PDF error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
