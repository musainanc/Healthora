# Project Charter: Healthora

## 1. Project Purpose and Objectives
Healthora is a comprehensive health and wellness web application designed to help users monitor and improve their overall well-being through a single platform. The system combines personalized health metrics, calorie and nutrition tracking, weight goals, progress monitoring, diet planning, blood test and micronutrient tracking, and an AI-powered health assistant. The project aims to provide users with accessible, personalized, and data-driven tools for managing everyday health and wellness goals.

## 2. Stakeholders & Roles
### Customers and Key Users
* **Health-conscious individuals:** Users who want to monitor and improve their general health and wellness.
* **Fitness and weight-management users:** Individuals aiming to lose, gain, or maintain weight while tracking calories, nutrition, and progress.
* **Users interested in nutrition tracking:** Individuals who want to monitor their diet, micronutrient intake, and eating habits.
* **Users monitoring health metrics:** Individuals who want to record blood test values and receive understandable, non-diagnostic health insights.

### Roles
* **Product Owner:** Musa İnanç
* **Software Engineering Team:**
    * **Musa İnanç — Project Manager & AI/Frontend Developer:** AI Chat Companion & API integration, authentication, progress tracker, system architecture, and AI development pipeline.
    * **Saltuğ Şamcı — Frontend Developer & Requirements Engineer:** Main UI, weight goal system, BMR/BMI and calorie calculation research, requirements specification, and functional test scenarios.
    * **Hasan Gündüz — Backend & Database Developer:** Database development, blood values module, health metrics research, Domain Model, and E-R Diagram.
    * **Taha Ufkun Özer — Backend/AI & DevOps Developer:** RAG and context management, database development, cloud deployment, CI/CD pipeline, and Git branching/versioning.
    * **İlayda Şen — Frontend Developer & Test Engineer:** Calendar and diet tracking interfaces, diet/nutrition research, unit and functional testing, code coverage, and performance testing.
    * **Ege Timor — Frontend & Security Developer:** Authentication, registration/login interfaces, user health data input, security testing, SonarQube analysis, and penetration testing.
* **GH Repo/Project URL:** https://github.com/musainanc/Healthora

## 3. Project Scope

### Project domain
Healthora operates in the **health, wellness, nutrition, and fitness** domain. Its primary users are individuals who want to monitor health-related metrics, manage weight and nutrition goals, track their progress, and receive personalized wellness information. The application is intended as a personal wellness and tracking platform rather than a replacement for professional medical care.

### In-Scope
* **User Accounts and Health Profiles**
  * User registration, login, authentication, and authorization.
  * Collection and storage of relevant user information such as age, height, weight, activity level, and health goals.

* **Health and Metabolic Metrics**
  * BMI and BMR calculation.
  * Estimated daily calorie requirements based on user data and activity level.
  * Personalized calorie targets according to weight goals.

* **Weight Goals and Progress Tracking**
  * Weight maintenance, weight loss, and weight gain goals.
  * Target weight selection.
  * Progress indicators and historical progress tracking.
  * Streak-based tracking for selected health habits and goals.

* **Diet and Nutrition Tracking**
  * Calendar-based diet tracking.
  * Meal and calorie logging.
  * Diet planning and personalized nutrition recommendations.

* **AI Health Assistant**
  * Conversational AI assistant for health, nutrition, and wellness-related questions.
  * Personalized responses using health and nutrition data stored in the user's profile.
  * Retrieval-Augmented Generation (RAG) and context management for relevant health and nutrition information.

* **Blood Test and Micronutrient Tracking**
  * Manual entry and tracking of selected blood test values.
  * Presentation of reference-based information related to selected biomarkers.
  * Tracking of micronutrients such as vitamins and minerals.
  * AI-assisted explanations of recorded values and general wellness-oriented insights, with appropriate medical disclaimers.

### Out-of-Scope
* Integration with smartwatches, fitness bands, heart-rate monitors, or other wearable/mobile health devices.
* Real-time heart rate, ECG, blood pressure, glucose, or other sensor-based monitoring.
* Medical diagnosis, disease confirmation, or replacement of professional medical advice.
* Prescription of medication or medical treatment.
* Emergency health monitoring or emergency medical services.
* Direct integration with hospitals, laboratories, pharmacies, or electronic health record systems.
* Native iOS or Android applications; the initial version will focus on the web platform.

## 4. Technology Stack

### Backend Stack
* Node.js
* Express.js
* REST API
* Firebase Authentication
* PostgreSQL
* Cloud-based deployment and CI/CD

### Frontend Stack
* React 
* JavaScript / TypeScript
* HTML5
* CSS3

### AI Stack

#### Application AI
* **Open-source LLMs (Gemma / Qwen model families):** Used as the underlying models for Healthora's AI health assistant.
* **Retrieval-Augmented Generation (RAG):** Used to retrieve relevant health and nutrition information and provide it as context to the AI assistant.
* **Context Management:** Used to incorporate relevant user data, such as health metrics, goals, nutrition records, and tracked values, when generating personalized responses.
* **Embeddings and Vector Retrieval:** Used to retrieve relevant information for the RAG pipeline.

#### AI-Assisted Development Pipeline
* **Gemini — Prompt Engineering:** Used to design, experiment with, evaluate, and refine prompts for the application's AI features and development workflows.
* **Claude — Code Generation:** Used as the primary AI coding assistant for generating implementations, refactoring code, assisting with debugging, and developing features from defined requirements.
* **ChatGPT — Code Review and Test Creation:** Used to review generated and manually written code, identify potential issues, suggest improvements, and assist developers in creating unit, functional, and edge-case test scenarios.
* **Human Review:** AI-generated code, tests, and technical suggestions will be reviewed and validated by team members before being accepted into the codebase.

## 5. Project Milestones
| Deliverable                       | Deadline          |
|---                                |---                |
| Project Charter                   | 02.10.2026 23:59  |
| Requirements Definition Report    | 11.10.2026 23:59  |
| Requirement Analysis Report       | 18.10.2026 23:59  |
| Software Design Report            | 15.11.2026 23:59  |
| Software Testing Report           | 22.11.2026 23:59  |
| Codebase                          | 30.11.2026 23:59  |
| Presentation                      | TBA (see sched.)  |
