const express = require("express");
const router = express.Router();
const axios = require("axios");
const { body, validationResult } = require("express-validator");
const DiagnosisLog = require("../models/DiagnosisLog");
const Patient = require("../models/Patient");
const { auth, authorize } = require("../middleware/auth");

// Mock AI function (replace with actual OpenAI API call)
const getAISymptomAnalysis = async (symptoms, age, gender, history) => {
  // In production, replace this with actual OpenAI API call
  // For now, return mock data
  const possibleConditions = [
    "Common Cold",
    "Viral Infection",
    "Allergic Reaction",
  ];

  const riskLevel =
    symptoms.toLowerCase().includes("severe") ||
    symptoms.toLowerCase().includes("chest pain")
      ? "high"
      : "medium";

  const suggestedTests =
    riskLevel === "high"
      ? ["Blood Test", "Chest X-Ray", "ECG"]
      : ["Blood Test", "Physical Examination"];

  return {
    possibleConditions,
    riskLevel,
    suggestedTests,
    explanation: `Based on the symptoms: ${symptoms}, the patient may be experiencing ${
      possibleConditions[0]
    }. It is recommended to ${
      riskLevel === "high"
        ? "seek immediate medical attention"
        : "monitor symptoms and follow up if they persist"
    }.`,
    lifestyleRecommendations:
      "Rest, stay hydrated, avoid strenuous activities. If symptoms worsen, contact healthcare provider immediately.",
    preventiveAdvice:
      "Maintain good hygiene, get adequate sleep, eat a balanced diet, and consider vaccination if applicable.",
  };
};

// @route   POST /api/ai/symptom-checker
// @desc    AI Symptom Checker
// @access  Private (Doctor with Pro plan)
router.post(
  "/symptom-checker",
  [
    auth,
    authorize("doctor", "admin"),
    body("patientId").notEmpty().withMessage("Patient ID is required"),
    body("symptoms").trim().notEmpty().withMessage("Symptoms are required"),
    body("age").isInt({ min: 0 }).withMessage("Age must be a positive number"),
    body("gender")
      .isIn(["male", "female", "other"])
      .withMessage("Invalid gender"),
  ],
  async (req, res) => {
    try {
      // Check subscription plan
      if (req.user.subscriptionPlan === "free") {
        return res.status(403).json({
          message:
            "AI features require Pro subscription. Please upgrade your plan.",
        });
      }

      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { patientId, symptoms, age, gender, history } = req.body;

      // Get patient info
      const patient = await Patient.findById(patientId);
      if (!patient) {
        return res.status(404).json({ message: "Patient not found" });
      }

      // Call AI service
      let aiResponse;
      try {
        aiResponse = await getAISymptomAnalysis(
          symptoms,
          age || patient.age,
          gender || patient.gender,
          history
        );
      } catch (error) {
        console.error("AI service error:", error);
        // Fallback: return basic analysis even if AI fails
        aiResponse = {
          possibleConditions: ["General Consultation Required"],
          riskLevel: "medium",
          suggestedTests: ["Physical Examination"],
          explanation:
            "AI service temporarily unavailable. Please consult based on clinical judgment.",
          lifestyleRecommendations: "Follow standard medical protocols.",
          preventiveAdvice: "Maintain regular health checkups.",
        };
      }

      // Save diagnosis log
      const diagnosisLog = new DiagnosisLog({
        patientId,
        doctorId: req.user._id,
        symptoms,
        age: age || patient.age,
        gender: gender || patient.gender,
        history,
        aiResponse,
        riskLevel: aiResponse.riskLevel,
      });

      await diagnosisLog.save();

      res.json({
        diagnosisLog,
        aiResponse,
      });
    } catch (error) {
      console.error("Symptom checker error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   POST /api/ai/prescription-explanation
// @desc    Generate prescription explanation
// @access  Private (Doctor with Pro plan)
router.post(
  "/prescription-explanation",
  [
    auth,
    authorize("doctor", "admin"),
    body("prescriptionId")
      .notEmpty()
      .withMessage("Prescription ID is required"),
    body("language").optional().isIn(["en", "ur"]),
  ],
  async (req, res) => {
    try {
      if (req.user.subscriptionPlan === "free") {
        return res.status(403).json({
          message: "AI features require Pro subscription.",
        });
      }

      const { prescriptionId, language = "en" } = req.body;

      // In production, call OpenAI API here
      // For now, return mock explanation
      const explanation = {
        en: "This prescription contains medications to treat your condition. Please take them as directed by your doctor. Follow the dosage instructions carefully and complete the full course of treatment.",
        ur: "یہ نسخہ آپ کی حالت کے علاج کے لیے ادویات پر مشتمل ہے۔ براہ کرم اپنے ڈاکٹر کی ہدایات کے مطابق انہیں لیں۔ خوراک کی ہدایات پر احتیاط سے عمل کریں اور علاج کا مکمل کورس مکمل کریں۔",
      };

      const lifestyleRecommendations = {
        en: "Maintain a healthy diet, get adequate rest, stay hydrated, and avoid activities that may worsen your condition.",
        ur: "صحت مند غذا برقرار رکھیں، مناسب آرام کریں، ہائیڈریٹ رہیں، اور ایسی سرگرمیوں سے گریز کریں جو آپ کی حالت کو خراب کر سکتی ہیں۔",
      };

      res.json({
        explanation: explanation[language],
        lifestyleRecommendations: lifestyleRecommendations[language],
        preventiveAdvice:
          language === "ur"
            ? "باقاعدہ صحت کی جانچ کروائیں اور اپنے ڈاکٹر کی ہدایات پر عمل کریں۔"
            : "Schedule regular health checkups and follow your doctor's instructions.",
      });
    } catch (error) {
      console.error("Prescription explanation error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// @route   GET /api/ai/risk-flagging/:patientId
// @desc    Check for risk patterns
// @access  Private (Doctor with Pro plan)
router.get(
  "/risk-flagging/:patientId",
  auth,
  authorize("doctor", "admin"),
  async (req, res) => {
    try {
      if (req.user.subscriptionPlan === "free") {
        return res.status(403).json({
          message: "AI features require Pro subscription.",
        });
      }

      const { patientId } = req.params;

      // Get patient's diagnosis history
      const diagnosisLogs = await DiagnosisLog.find({ patientId })
        .sort({ createdAt: -1 })
        .limit(10);

      // Analyze patterns
      const riskFlags = [];

      // Check for repeated infections
      const infectionKeywords = ["infection", "fever", "cough", "cold"];
      const infectionCount = diagnosisLogs.filter((log) =>
        infectionKeywords.some((keyword) =>
          log.symptoms.toLowerCase().includes(keyword)
        )
      ).length;

      if (infectionCount >= 3) {
        riskFlags.push({
          type: "repeated_infection",
          severity: "medium",
          message:
            "Patient shows pattern of repeated infections. Consider comprehensive immune system evaluation.",
        });
      }

      // Check for high-risk combinations
      const highRiskLogs = diagnosisLogs.filter(
        (log) => log.riskLevel === "high"
      );
      if (highRiskLogs.length >= 2) {
        riskFlags.push({
          type: "high_risk_pattern",
          severity: "high",
          message:
            "Multiple high-risk diagnoses detected. Immediate attention recommended.",
        });
      }

      // Check for chronic symptoms
      const chronicKeywords = ["chronic", "persistent", "ongoing", "long-term"];
      const chronicCount = diagnosisLogs.filter((log) =>
        chronicKeywords.some(
          (keyword) =>
            log.symptoms.toLowerCase().includes(keyword) ||
            log.aiResponse?.explanation?.toLowerCase().includes(keyword)
        )
      ).length;

      if (chronicCount >= 2) {
        riskFlags.push({
          type: "chronic_symptoms",
          severity: "medium",
          message:
            "Chronic symptom patterns detected. Consider specialist referral.",
        });
      }

      res.json({
        riskFlags,
        diagnosisCount: diagnosisLogs.length,
        lastDiagnosis: diagnosisLogs[0] || null,
      });
    } catch (error) {
      console.error("Risk flagging error:", error);
      res.status(500).json({ message: "Server error" });
    }
  }
);

module.exports = router;
