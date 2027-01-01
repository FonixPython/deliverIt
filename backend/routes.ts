import express from 'express';
import { validateBody } from './Middleware/requestValidation';
import { RegisterUser, RegisterUserBody, LoginUser, LoginUserBody, LogoutUser, DeleteUser, DeleteUserBody, ChangePassword, ChangePasswordBody, EditUser, EditUserBody } from './Controllers/userController';
import { CreateProject, CreateProjectBody, EditProject, EditProjectBody, DeleteProject, DeleteProjectBody } from './Controllers/projectController';
import { auth } from './Middleware/auth';
export const router = express.Router();

// Users

router.post("/api/registerUser", validateBody(RegisterUserBody), auth("none"), RegisterUser)
router.post("/api/loginUser", validateBody(LoginUserBody), auth("none"), LoginUser)
router.post("/api/logoutUser", auth("user"), LogoutUser)
router.post("/api/deleteUser", validateBody(DeleteUserBody), auth("user"), DeleteUser)
router.post("/api/editUser", validateBody(EditUserBody), auth("user"), EditUser)
router.post("/api/changePassword", validateBody(ChangePasswordBody), auth("user"), ChangePassword)

// Projects

router.post("/api/createProject", validateBody(CreateProjectBody), auth("user"), CreateProject)
router.post("/api/editProject", validateBody(EditProjectBody), auth("user"), EditProject)
router.post("/api/deleteProject", validateBody(DeleteProjectBody), auth("user"), DeleteProject)


