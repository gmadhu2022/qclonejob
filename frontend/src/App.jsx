import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import About from "./pages/About";
import Contact from "./pages/Contact";
import { Promotions, RecruitmentServices, JobSearchService, InstituteServices } from "./pages/Services";
import Login from "./pages/Login";
import { ChangePassword, Register, ForgotPassword, ResetPassword } from "./pages/Misc";
import { ProtectedRoute } from "./components/ui";
import JobSeeker from "./pages/jobseeker/JobSeeker";
import Enterprise from "./pages/enterprise/Enterprise";
import Institute from "./pages/institute/Institute";
import Admin from "./pages/admin/Admin";
import Stella from "./components/stella/Stella";

export default function App() {
  return (
    <>
    <Routes>
      {/* Public */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/:role" element={<Login />} />
      {/* Bare /register opens the chooser; the :role form still deep-links. */}
      <Route path="/register" element={<Register />} />
      <Route path="/register/:role" element={<Register />} />
      <Route path="/change-password" element={<ChangePassword />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/about" element={<About />} />
      <Route path="/services/promotions"  element={<Promotions />} />
      <Route path="/services/recruitment" element={<RecruitmentServices />} />
      <Route path="/services/job-search"  element={<JobSearchService />} />
      <Route path="/services/institute"   element={<InstituteServices />} />
      <Route path="/contact" element={<Contact />} />

      {/* Role dashboards */}
      <Route path="/jobseeker/*" element={
        <ProtectedRoute role="jobseeker"><JobSeeker /></ProtectedRoute>
      } />
      <Route path="/enterprise/*" element={
        <ProtectedRoute role="enterprise"><Enterprise /></ProtectedRoute>
      } />
      <Route path="/institute/*" element={
        <ProtectedRoute role="institute"><Institute /></ProtectedRoute>
      } />
      <Route path="/admin/*" element={
        <ProtectedRoute role="admin"><Admin /></ProtectedRoute>
      } />

      <Route path="*" element={<Home />} />
    </Routes>
    {/* Stella, the AI assistant: floating on every page */}
    <Stella />
    </>
  );
}
