const mongoose = require("mongoose");

const diagnosisLogSchema = new mongoose.Schema({
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Patient",
    required: true,
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  symptoms: {
    type: String,
    required: true,
  },
  age: {
    type: Number,
  },
  gender: {
    type: String,
  },
  history: {
    type: String,
  },
  aiResponse: {
    possibleConditions: [String],
    riskLevel: {
      type: String,
      enum: ["low", "medium", "high"],
    },
    suggestedTests: [String],
    explanation: String,
    lifestyleRecommendations: String,
    preventiveAdvice: String,
  },
  riskLevel: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "low",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("DiagnosisLog", diagnosisLogSchema);
