import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy } from 'react';
import Disclaimer from '../pages/landingpage/Disclaimer';
import EmailConfirmed from '../pages/landingpage/EmailConfirmed';
import { DashboardLayout } from '../components/Layout/DashboardLayout';
import { RequireRole } from '../components/RequireRole';

const Login = lazy(() => import('../pages/admin/Login'));
const Overview = lazy(() => import('../pages/admin/Overview'));
const Users = lazy(() => import('../pages/admin/Users'));
const Families = lazy(() => import('../pages/admin/Families'));
const Species = lazy(() => import('../pages/admin/Species'));
const Projects = lazy(() => import('../pages/admin/Projects'));
const Specimens = lazy(() => import('../pages/admin/Specimens'));
const SpecimensInspection = lazy(() => import('../pages/admin/SpecimensInspection'));
const ProjectDetails = lazy(() => import('../pages/admin/ProjectDetails'));
const ContentHub = lazy(() => import('../pages/admin/ContentHub'));
const VizinhancaBiomas = lazy(() => import('../pages/admin/VizinhancaBiomas'));
const VizinhancaPainel = lazy(() => import('../pages/admin/VizinhancaPainel'));
const VizinhancaSolicitacoes = lazy(() => import('../pages/admin/VizinhancaSolicitacoes'));
const MeusPlantios = lazy(() => import('../pages/admin/MeusPlantios'));
const MapaReflorestamento = lazy(() => import('../pages/admin/MapaReflorestamento'));
const ParticiparVizinhancaVerde = lazy(() => import('../pages/admin/ParticiparVizinhancaVerde'));
const EducationalContent = lazy(() => import('../pages/admin/EducationalContent'));
const AuditLogs = lazy(() => import('../pages/admin/AuditLogs'));
const ProjectMap = lazy(() => import('../pages/admin/ProjectMap'));
const GlobalMap = lazy(() => import('../pages/admin/GlobalMap'));
const ProjectMapViz = lazy(() => import('../components/Maps/ProjectMapViz').then(m => ({ default: m.ProjectMapViz })));
const Unauthorized = lazy(() => import('../pages/Unauthorized'));

import {
    GLOBAL_MANAGEMENT_ROLES,
    FAMILIES_MANAGEMENT_ROLES,
    SCIENTIFIC_CATALOG_ROLES,
    GLOBAL_MAP_ROLES,
    USER_MANAGEMENT_ROLES,
    LOCAL_PROJECT_ROLES,
    PLANTING_COLLABORATOR_ROLES,
    REFORESTATION_MAP_ROLES,
} from './roleConstants';
import { PrivateRoute } from './guards';

export const adminRouter = createBrowserRouter([
    {
        path: '/login',
        element: <Login />,
    },
    {
        // OAuth redirect route - /admin/login
        path: '/admin/login',
        element: <Login />,
    },
    {
        path: '/disclaimer',
        element: <Disclaimer />,
    },
    {
        path: '/email-confirmed',
        element: <EmailConfirmed />,
    },
    {
        path: '/participar-vizinhanca-verde',
        element: <ParticiparVizinhancaVerde />,
    },
    {
        // OAuth redirect route - /admin/dashboard redirects to main dashboard
        path: '/admin/dashboard',
        element: <Navigate to="/" replace />,
    },
    {
        path: '/',
        element: (
            <PrivateRoute>
                <DashboardLayout />
            </PrivateRoute>
        ),
        children: [
            {
                index: true,
                element: <Overview />,
            },
            {
                path: 'dashboard',
                element: <Navigate to="/" replace />,
            },
            {
                path: 'unauthorized',
                element: <Unauthorized />,
            },
            {
                element: <RequireRole allowedRoles={LOCAL_PROJECT_ROLES} requireLocalId redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'project-map',
                        element: <ProjectMap />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={USER_MANAGEMENT_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'users',
                        element: <Users />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={GLOBAL_MANAGEMENT_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'projects',
                        element: <Projects />,
                    },
                    {
                        path: 'projects/:id',
                        element: <ProjectDetails />,
                    },
                    {
                        path: 'conteudo',
                        element: <ContentHub />,
                    },
                    {
                        path: 'conteudo/vizinhanca-verde',
                        element: <VizinhancaBiomas />,
                    },
                    {
                        path: 'vizinhanca-verde/painel',
                        element: <VizinhancaPainel />,
                    },
                    {
                        path: 'vizinhanca-verde/solicitacoes',
                        element: <VizinhancaSolicitacoes />,
                    },
                    {
                        path: 'conteudo-didatico',
                        element: <EducationalContent />,
                    },
                    {
                        path: 'seguranca/logs',
                        element: <AuditLogs />,
                    },
                    {
                        path: 'mapa-projetos',
                        element: <ProjectMapViz />,
                    },
                    {
                        path: 'specimens-inspection',
                        element: <SpecimensInspection />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={FAMILIES_MANAGEMENT_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'families',
                        element: <Families />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={SCIENTIFIC_CATALOG_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'species',
                        element: <Species />,
                    },
                    {
                        path: 'specimens',
                        element: <Specimens />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={GLOBAL_MAP_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'mapa-global',
                        element: <GlobalMap />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={PLANTING_COLLABORATOR_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'meus-plantios',
                        element: <MeusPlantios />,
                    },
                ],
            },
            {
                element: <RequireRole allowedRoles={REFORESTATION_MAP_ROLES} redirectTo="/unauthorized" />,
                children: [
                    {
                        path: 'mapa-reflorestamento',
                        element: <MapaReflorestamento />,
                    },
                ],
            },
        ],
    },
    {
        path: '*',
        element: <Navigate to="/" replace />
    }
]);
