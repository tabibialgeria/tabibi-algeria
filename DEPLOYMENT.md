# 🚀 Deployment Guide: Tabibi Algeria

This guide helps you deploy **Tabibi Algeria** to GitHub, Vercel, and configure Firebase for production.

## 1. Preparation for GitHub

### Security Audit
- ✅ **API Keys**: All database interactions are securely handled client-side using Firebase Firestore SDK with robust firestore security rules (`firestore.rules`). No custom server backend is required for production deployments on Vercel.
- ✅ **Environment Variables**: Use `.env` file (copied from `.env.example`).
- ✅ **Firestore Rules**: Ensure `firestore.rules` are deployed to your Firebase project.

### Pushing to GitHub
1. Create a new repository on GitHub.
2. Initialize and push your code:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Tabibi Algeria"
   git branch -M main
   git remote add origin https://github.com/yourusername/tabibi-algeria.git
   git push -u origin main
   ```

## 2. Deploying to Vercel

1. Connect your GitHub repository to [Vercel](https://vercel.com).
2. **Environment Variables**: Add the following in the Vercel project settings:
   - `VITE_FIREBASE_API_KEY`: From your Firebase project.
   - `VITE_FIREBASE_AUTH_DOMAIN`: From your Firebase project.
   - `VITE_FIREBASE_PROJECT_ID`: From your Firebase project.
   - `VITE_FIREBASE_STORAGE_BUCKET`: From your Firebase project.
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`: From your Firebase project.
   - `VITE_FIREBASE_APP_ID`: From your Firebase project.
3. Vercel will automatically detect the React Vite configuration and deploy the app as a high-performance static SPA.

## 3. Configuring Firebase Phone Authentication

To enable real SMS verification for doctors:

1. **Firebase Console**:
   - Go to **Authentication** -> **Sign-in method**.
   - Enable **Phone** provider.
2. **Authorized Domains**:
   - Go to **Authentication** -> **Settings** -> **Authorized domains**.
   - Add your Vercel domain (e.g., `tabibi-algeria.vercel.app`).
   - Add `localhost` for development.
3. **SMS Verification Limits**:
   - Firebase Free Tier (Spark) has a limit of 10 SMS/day. Consider upgrading to Blaze (Pay-as-you-go) for production usage.
4. **Recaptcha**:
   - The app uses an invisible reCAPTCHA. No extra configuration is needed unless you want to use reCAPTCHA Enterprise.

## 4. Configuring Firebase App Check (Security Layer)

Firebase App Check helps protect your backend resources from abuse, billing fraud, and unauthorized access.

1. **Obtain reCAPTCHA v3 Keys**:
   - Go to the [Google reCAPTCHA Console](https://www.google.com/recaptcha/admin).
   - Register a new site under **reCAPTCHA v3**.
   - Add your domains (e.g., `localhost`, `tabibi-algeria.vercel.app`).
   - Copy the **Site Key** and **Secret Key**.

2. **Register App Check in Firebase**:
   - Go to **Firebase Console** -> **Build** -> **App Check**.
   - Click **Get Started** -> Choose **reCAPTCHA v3**.
   - Paste the reCAPTCHA v3 **Secret Key** and save.

3. **Environments & Deployment**:
   - Add `VITE_RECAPTCHA_SITE_KEY` as an environment variable in **Vercel** containing your reCAPTCHA v3 **Site Key**.
   - During local development, the applet automatically enables a self-correcting **debug provider** (`(self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;`) so you don't get blocked by security checks while testing locally.

## 5. Clean Production Build

- **Frontend**: React + Vite (compiled into ultra-light static assets in `dist/`).
- **Scripts**:
  - `npm run build`: Generates the production bundle.
  - `npm run lint`: Checks for TS and code quality warnings.

---

**Tabibi Algeria** - Built with ❤️ for the Algerian medical community.
