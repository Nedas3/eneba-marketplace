import { lazy, type ComponentType } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { Layout } from './components/Layout'
import { RouteError } from './components/RouteError'
import { RequireAuth } from './components/auth/RequireAuth'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'

/**
 * Every page but the homepage is its own file, downloaded when first opened.
 * The homepage stays in the main file: most visits start there.
 */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((module) => ({ default: module[name] })))
}

const AccountPage = page(() => import('./pages/AccountPage'), 'AccountPage')
const CartPage = page(() => import('./pages/CartPage'), 'CartPage')
const CheckoutPage = page(() => import('./pages/CheckoutPage'), 'CheckoutPage')
const LoginPage = page(() => import('./pages/LoginPage'), 'LoginPage')
const OrderPage = page(() => import('./pages/OrderPage'), 'OrderPage')
const OrdersPage = page(() => import('./pages/OrdersPage'), 'OrdersPage')
const ProductPage = page(() => import('./pages/ProductPage'), 'ProductPage')
const RegisterPage = page(() => import('./pages/RegisterPage'), 'RegisterPage')
const StorePage = page(() => import('./pages/StorePage'), 'StorePage')

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    // Only if the layout itself fails: the error page on its own.
    errorElement: <RouteError />,
    children: [
      {
        // A page that fails shows the error page inside the layout.
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/store', element: <StorePage /> },
          { path: '/product/:slug', element: <ProductPage /> },
          { path: '/cart', element: <CartPage /> },
          {
            path: '/checkout',
            element: (
              <RequireAuth>
                <CheckoutPage />
              </RequireAuth>
            ),
          },
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          {
            path: '/account',
            element: (
              <RequireAuth>
                <AccountPage />
              </RequireAuth>
            ),
          },
          {
            path: '/orders',
            element: (
              <RequireAuth>
                <OrdersPage />
              </RequireAuth>
            ),
          },
          {
            path: '/orders/:id',
            element: (
              <RequireAuth>
                <OrderPage />
              </RequireAuth>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
