
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Features from "./components/Features";
import Stats from "./components/Stats";
import CTA from "./components/CTA";
import Footer from "./components/Footer";

import SignUpForm from "./components/SignUpForm";
import Login from "./components/Login";
import Profile from "./components/Profile";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginRequired from "./components/LoginRequired";

import Wardrobe from "./components/Wardrobe";
import AddClothing from "./components/AddClothing";
import WardrobeAnalytics from "./components/WardrobeAnalytics";

import OutfitBuilder from "./components/OutfitBuilder";
import OutfitGenerator from "./components/OutfitGenerator";

import QuickAdd from "./components/QuickAdd";

function Home() {
  return (
    <>
      <Navbar />
      <Hero />
      <Features />
      <Stats />
      <CTA />
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/signup" element={<SignUpForm />} />
        <Route path="/login" element={<Login />} />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        <Route
          path="/login-required"
          element={<LoginRequired />}
        />

        <Route
          path="/wardrobe"
          element={
            <ProtectedRoute>
              <Wardrobe />
            </ProtectedRoute>
          }
        />

        <Route
          path="/add-clothing"
          element={
            <ProtectedRoute>
              <AddClothing />
            </ProtectedRoute>
          }
        />

        <Route
          path="/wardrobe/quick-add"
          element={
            <ProtectedRoute>
              <QuickAdd />
            </ProtectedRoute>
          }
        />

        <Route
          path="/wardrobe/analytics"
          element={
            <ProtectedRoute>
              <WardrobeAnalytics />
            </ProtectedRoute>
          }
        />

        <Route
          path="/outfits"
          element={
            <ProtectedRoute>
              <OutfitBuilder />
            </ProtectedRoute>
          }
        />

        <Route
          path="/outfits/generate"
          element={
            <ProtectedRoute>
              <OutfitGenerator />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
