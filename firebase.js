const admin = require('firebase-admin');
const path = require('path');
require('dotenv').config();

let firebaseApp = null;

/**
 * Initialize Firebase Admin SDK with service account
 */
const initializeFirebase = () => {
    if (firebaseApp) {
        return firebaseApp;
    }

    try {
        const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './serviceAccountKey.json';
        const serviceAccount = require(path.resolve(serviceAccountPath));

        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });

        console.log('✅ Firebase Admin SDK initialized successfully');
        return firebaseApp;
    } catch (error) {
        console.error('❌ Error initializing Firebase Admin SDK:', error.message);
        throw error;
    }
};

/**
 * Get Firebase Admin instance
 */
const getFirebaseAdmin = () => {
    if (!firebaseApp) {
        throw new Error('Firebase Admin SDK not initialized. Call initializeFirebase() first.');
    }
    return admin;
};

module.exports = {
    initializeFirebase,
    getFirebaseAdmin
};
