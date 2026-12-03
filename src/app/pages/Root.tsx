import { Suspense, lazy } from "react";
import { Route, Routes } from "react-router-dom";
import { CustomCursor } from "../components/CustomCursor";
import { ScrollToTop } from "../components/ScrollToTop";
import { ContactPage } from "./ContactPage";
import { Home } from "./Home";
import { NotFound } from "./NotFound";
import { ProjectPage } from "./ProjectPage";

const AdminPage = lazy(() => import("./AdminPage").then((m) => ({ default: m.AdminPage })));

export function Root() {
  return (
    <>
      <ScrollToTop />
      <CustomCursor />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/project/:slug" element={<ProjectPage />} />
        <Route
          path="/admin"
          element={
            <Suspense fallback={null}>
              <AdminPage />
            </Suspense>
          }
        />
        <Route path="/404" element={<NotFound />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
