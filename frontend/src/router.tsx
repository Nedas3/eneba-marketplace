import { createBrowserRouter, type RouteObject } from 'react-router'
import { Layout } from './components/Layout'
import { RouteError } from './components/RouteError'
import { RequireAuth } from './components/auth/RequireAuth'
import { AccountPage } from './pages/AccountPage'
import { CartPage } from './pages/CartPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrderPage } from './pages/OrderPage'
import { OrdersPage } from './pages/OrdersPage'
import { ProductPage } from './pages/ProductPage'
import { RegisterPage } from './pages/RegisterPage'
import { StorePage } from './pages/StorePage'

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
