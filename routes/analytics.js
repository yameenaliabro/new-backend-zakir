const express = require("express");
const router = express.Router();
const Patient = require("../models/Patient");
const Appointment = require("../models/Appointment");
const Prescription = require("../models/Prescription");
const User = require("../models/User");
const DiagnosisLog = require("../models/DiagnosisLog");
const { auth, authorize } = require("../middleware/auth");

// @route   GET /api/analytics/admin
// @desc    Get admin analytics
// @access  Private (Admin)
router.get("/admin", auth, authorize("admin"), async (req, res) => {
  try {
    const totalPatients = await Patient.countDocuments();
    const totalDoctors = await User.countDocuments({ role: "doctor" });
    const totalAppointments = await Appointment.countDocuments();

    // Monthly appointments
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthlyAppointments = await Appointment.countDocuments({
      createdAt: { $gte: startOfMonth },
    });

    // Revenue (simulated)
    const completedAppointments = await Appointment.countDocuments({
      status: "completed",
    });
    const revenue = completedAppointments * 1000; // Simulated: 1000 per appointment

    // Most common diagnosis (from diagnosis logs)
    const diagnosisStats = await DiagnosisLog.aggregate([
      {
        $group: {
          _id: "$aiResponse.possibleConditions",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);

    res.json({
      totalPatients,
      totalDoctors,
      totalAppointments,
      monthlyAppointments,
      revenue,
      diagnosisStats,
    });
  } catch (error) {
    console.error("Admin analytics error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   GET /api/analytics/doctor
// @desc    Get doctor analytics
// @access  Private (Doctor)
router.get("/doctor", auth, authorize("doctor"), async (req, res) => {
  try {
    const doctorId = req.user._id;

    // Today's appointments
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const dailyAppointments = await Appointment.countDocuments({
      doctorId,
      date: { $gte: today, $lt: tomorrow },
    });

    // Monthly stats
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyAppointments = await Appointment.countDocuments({
      doctorId,
      createdAt: { $gte: startOfMonth },
    });

    const prescriptionCount = await Prescription.countDocuments({
      doctorId,
      createdAt: { $gte: startOfMonth },
    });

    // Upcoming appointments
    const upcomingAppointments = await Appointment.find({
      doctorId,
      date: { $gte: today },
      status: { $in: ["pending", "confirmed"] },
    })
      .populate("patientId", "name age gender")
      .sort({ date: 1, time: 1 })
      .limit(10);

    res.json({
      dailyAppointments,
      monthlyAppointments,
      prescriptionCount,
      upcomingAppointments,
    });
  } catch (error) {
    console.error("Doctor analytics error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route   GET /api/analytics/patient/:patientId/history
// @desc    Get patient medical history timeline
// @access  Private
router.get("/patient/:patientId/history", auth, async (req, res) => {
  try {
    const { patientId } = req.params;

    const appointments = await Appointment.find({ patientId })
      .populate("doctorId", "name")
      .sort({ date: -1 });

    const prescriptions = await Prescription.find({ patientId })
      .populate("doctorId", "name")
      .sort({ createdAt: -1 });

    const diagnosisLogs = await DiagnosisLog.find({ patientId })
      .populate("doctorId", "name")
      .sort({ createdAt: -1 });

    // Combine and sort by date
    const timeline = [
      ...appointments.map((apt) => ({
        type: "appointment",
        date: apt.date,
        data: apt,
      })),
      ...prescriptions.map((pres) => ({
        type: "prescription",
        date: pres.createdAt,
        data: pres,
      })),
      ...diagnosisLogs.map((diag) => ({
        type: "diagnosis",
        date: diag.createdAt,
        data: diag,
      })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json(timeline);
  } catch (error) {
    console.error("Patient history error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
