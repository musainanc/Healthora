# Project Charter: Healthora

## 1. Project Purpose and Objectives
Healthora is a comprehensive health and wellness web application designed to help users monitor and improve their overall well-being through a single platform. The system combines personalized health metrics, calorie and nutrition tracking, weight goals, progress monitoring, diet planning, blood test and micronutrient tracking, and an AI-powered health assistant. The project aims to provide users with accessible, personalized, and data-driven tools for managing everyday health and wellness goals.

## 2. Stakeholders & Roles
* **Product Owner:** Musa İnanç
* **Software Engineering Team:**
    * **Musa İnanç:** Project Management, AI Chat Assistant & API Integration, Authentication, Progress Tracker, AI Development Pipeline Documentation
    * **Saltuğ Şamcı:** Main UI, Weight Goal System, BMR/BMI & Calorie Calculation Research, Requirements: User Stories / Use Cases, Preparing Functional Test Scenarios
    * **Hasan Gündüz:** Blood Values Module, Health Metrics Research, Database Development, Domain Model & E-R Diagram
    * **Taha Ufkun Özer:** Database Development, RAG & Context Management, Cloud Deployment, CI/CD & Deployment Pipeline
    * **İlayda Şen:** Diet & Nutrition Research, Calendar and Diet Tracking, Unit & Functional Testing, Code Coverage and Performance Tests
    * **Ege Timor:** Authentication, User Registration/Login, User Health Data Input, Security Testing, SonarQube Analysis & Penetration Testing, Sequence/Class Diagrams
* **GH Repo/Project URL:** 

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
* Large Language Model API
* Retrieval-Augmented Generation (RAG)
* Context management
* AI coding assistants and agent-based development tools for the project development pipeline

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
