const firebaseConfig = {
  apiKey: "AIzaSyAvJUmMVPMaIQhkEzwCu7to6BB1WhiUssQ",
  authDomain: "quiz-arena-dep3033.firebaseapp.com",
  databaseURL: "https://quiz-arena-dep3033-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "quiz-arena-dep3033",
  storageBucket: "quiz-arena-dep3033.firebasestorage.app",
  messagingSenderId: "804359248741",
  appId: "1:804359248741:web:4bf1e267fa3ff706151f8c"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// Change this PIN before sharing the link with students
const ADMIN_PIN = "2026";
