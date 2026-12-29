import express from 'express';
import { validateBody } from './Middleware/requestValidation';
import { RegisterUser, RegisterUserBody } from './Controllers/userController';
import { auth } from './Middleware/auth';
export const router = express.Router();

router.post("/api/registerUser", validateBody(RegisterUserBody), auth("none"), RegisterUser)