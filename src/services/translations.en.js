export default {
  "common": {
    "language": "Language",
    "unavailable": "Information unavailable",
    "member": "Healthora member",
    "email": "Email",
    "password": "Password",
    "demo": "Demo",
    "comingSoon": "Coming Soon",
    "logout": "Log Out",
    "loggingOut": "Logging out…",
    "kcalPerDay": "kcal/day"
  },
  "auth": {
    "loginTitle": "Welcome Back",
    "loginSubtitle": "Access your personal health and nutrition dashboard",
    "registerTitle": "Create Your Account",
    "registerSubtitle": "Start your journey towards a healthier, data-informed lifestyle",
    "login": "Log In",
    "loggingIn": "Logging In...",
    "register": "Sign Up",
    "registering": "Creating Account...",
    "registerLink": "Sign Up",
    "loginLink": "Log In",
    "noAccount": "Don't have an account?",
    "haveAccount": "Already have an account?",
    "emailPlaceholder": "example@healthora.com",
    "registerEmailPlaceholder": "yourname@healthora.com",
    "passwordPlaceholder": "At least 8 characters",
    "passwordHint": "Include an uppercase letter, a lowercase letter and a number.",
    "confirmPassword": "Confirm Password",
    "confirmPlaceholder": "Repeat password",
    "showPassword": "Show password",
    "hidePassword": "Hide password",
    "showPasswords": "Show passwords",
    "hidePasswords": "Hide passwords",
    "forgotPassword": "Forgot my password",
    "sending": "Sending...",
    "checkingSession": "Checking your session…",
    "resetConfirmation": "If an account exists for this email address, a password reset link has been sent.",
    "accountCreated": "Your account has been created.",
    "invalidCredential": "The email address or password is incorrect.",
    "loginFailed": "Unable to log in. Please try again.",
    "registerFailed": "Unable to create your account. Please try again.",
    "resetFailed": "Unable to send the password reset link. Please try again.",
    "emailInUse": "This email address is already in use.",
    "logoutFailed": "Unable to log out. Please try again.",
    "tooManyRequests": "Too many attempts. Please try again later.",
    "networkFailed": "Unable to connect. Check your internet connection and try again.",
    "unavailable": "This action is currently unavailable. Please try again later."
  },
  "validation": {
    "emailRequired": "An email address is required.",
    "emailInvalid": "Please enter a valid email address.",
    "passwordRequired": "A password is required.",
    "passwordLength": "Your password must be at least 8 characters long.",
    "passwordStrength": "Your password must contain an uppercase letter, a lowercase letter and a number.",
    "passwordMismatch": "The passwords do not match.",
    "currentWeight": "A valid current weight is required to set a goal.",
    "goalType": "Please select a weight goal.",
    "targetWeight": "Please enter a valid target weight greater than zero.",
    "loseWeight": "For weight loss, your target weight must be lower than your current weight.",
    "gainWeight": "For weight gain, your target weight must be higher than your current weight.",
    "maintainWeight": "To maintain weight, your target weight must match your current weight.",
    "strategy": "Please select a valid strategy for your calorie target."
  },
  "setup": {
    "title": "Firebase setup required",
    "instructions": "Copy <example>.env.example</example> to <local>.env.local</local> in the project folder and fill in your Firebase web app configuration.",
    "missing": "Missing configuration: {{fields}}",
    "invalid": "Unable to initialize Firebase. Check your configuration.",
    "restart": "Restart the development server after saving: <command>npm run dev</command>."
  },
  "dashboard": {
    "home": "Healthora home",
    "navigation": "Main navigation",
    "overview": "Overview",
    "myGoal": "My Goal",
    "skip": "Skip to content",
    "eyebrow": "MAKE TIME TO CARE FOR YOURSELF",
    "greeting": "Hello, <user>{{name}}</user>",
    "welcome": "Welcome to your wellness journey.",
    "subtitle": "Keep track of your daily balance and take small steps towards your goals.",
    "artCaption": "A more balanced you.",
    "mockTitle": "Preview with sample data.",
    "mockDescription": "The health measurements and daily records are not yours. Goal changes apply only to this session.",
    "futureTitle": "The next steps in your journey",
    "futureSubtitle": "More from Healthora is coming soon.",
    "growing": "Growing together",
    "footer": "Healthora · Healthy habits, every day.",
    "disclaimer": "This dashboard is for information only and does not provide medical diagnoses.",
    "features": {
      "meals": {
        "title": "Nutrition & Meals",
        "description": "Keep track of your meals and nutritional values in one place."
      },
      "progress": {
        "title": "Progress",
        "description": "Explore changes and habits over time."
      },
      "blood": {
        "title": "Blood Results",
        "description": "Review your lab records in an organized, understandable view."
      },
      "assistant": {
        "title": "AI Health Assistant",
        "description": "Get educational support for your wellness questions."
      }
    }
  },
  "summary": {
    "title": "Daily Summary",
    "subtitle": "Small steps, sustainable habits",
    "calories": "Daily calories",
    "water": "Water intake",
    "dailyTarget": "{{target}} {{unit}} daily target",
    "remaining": "{{value}} {{unit}} remaining",
    "overTarget": "{{value}} {{unit}} above target",
    "waterComplete": "Daily water target reached",
    "completed": "complete",
    "progressLabel": "Progress towards your {{title}} target",
    "progressValue": "{{percent}} complete; {{value}} of {{target}} {{unit}}"
  },
  "metrics": {
    "title": "Health Metrics",
    "subtitle": "Your overview at a glance",
    "bmi": "Body mass index",
    "classification": "BMI classification",
    "classificationDetail": "General classification · not a diagnosis",
    "normalRange": "Normal range",
    "bmr": "Basal metabolic rate",
    "bmrDetail": "Energy used at rest",
    "calorieTarget": "Daily calorie target",
    "calorieDetail": "Your weight goal for this session"
  },
  "goals": {
    "eyebrow": "YOUR OWN JOURNEY",
    "title": "Set your weight goal",
    "subtitle": "Choose your goal and adjust your daily energy overview.",
    "goal": "Your goal",
    "lose": {
      "label": "Lose weight",
      "description": "A lower target weight"
    },
    "maintain": {
      "label": "Maintain weight",
      "description": "Keep your current balance"
    },
    "gain": {
      "label": "Gain weight",
      "description": "A higher target weight"
    },
    "currentWeight": "Current weight",
    "targetWeight": "Target weight",
    "strategy": "Goal strategy",
    "gradual": "Gradual",
    "steady": "Standard",
    "balance": "Balance",
    "strategyOption": "{{label}} · {{adjustment}} {{unit}}",
    "maintainHint": "No energy adjustment is applied when maintaining weight.",
    "strategyHint": "Strategy values are for the UI preview only.",
    "save": "Save Goal",
    "sessionOnly": "For this session only",
    "saved": "Your goal was applied to this session. It has not been saved permanently and will reset when you reload the page.",
    "preview": "Goal preview",
    "mockPreview": "Sample goal preview",
    "previewTitle": "One step closer to your goal, every day.",
    "maintenance": "Maintenance calories",
    "adjustment": "Strategy adjustment",
    "selectedGoal": "Selected goal",
    "selectedStrategy": "Strategy",
    "disclaimer": "This preview is not personalized nutrition advice and does not provide medical diagnoses."
  }
};
