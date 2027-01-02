import express from "express";
import { validateBody } from './Middleware/requestValidation';
import { RegisterUser, RegisterUserBody, LoginUser, LoginUserBody, LogoutUser, DeleteUser, DeleteUserBody, ChangePassword, ChangePasswordBody, EditUser, EditUserBody, GetCurrentUser, GetAllUsers } from './Controllers/userController';
import { CreateProject, CreateProjectBody, EditProject, EditProjectBody, DeleteProject, DeleteProjectBody, GetPublicProjects, GetAllProjects, GetProject, GetProjectBody, EditProjectPermissions, EditProjectPermissionsBody } from './Controllers/projectController';
import { CreateSubClient, CreateSubClientBody, EditSubClient, EditSubClientBody, DeleteSubClient, DeleteSubClientBody, GetAllSubClients, GetProjectSubClients, GetProjectSubClientsBody, GetSubClient, GetSubClientBody } from './Controllers/subClientController';
import { uploadPictureMiddleware } from './Controllers/uploadController';
import { UploadImage, UploadImageBody } from './Controllers/imageController';
import { auth } from './Middleware/auth';
import { UploadProfilePicture } from './Controllers/pfpController';
import { ServeFile } from './Controllers/serveController';
export const router = express.Router();

// Serving files
router.get("/api/serveFile/:fileId", auth("none"), ServeFile)

// Users

router.post("/api/registerUser", validateBody(RegisterUserBody), auth("none"), RegisterUser)
router.post("/api/loginUser", validateBody(LoginUserBody), auth("none"), LoginUser)
router.post("/api/logoutUser", auth("user"), LogoutUser)
router.post("/api/deleteUser", validateBody(DeleteUserBody), auth("user"), DeleteUser)
router.post("/api/editUser", validateBody(EditUserBody), auth("user"), EditUser)
router.post("/api/changePassword", validateBody(ChangePasswordBody), auth("user"), ChangePassword)
router.post("/api/getCurrentUser", auth("user"), GetCurrentUser)
router.post("/api/getAllUsers", auth("admin"), GetAllUsers)

// Uploads

router.post("/api/uploadProfilePicture", auth("user"), uploadPictureMiddleware, UploadProfilePicture)
router.post("/api/uploadImage", auth("user"), uploadPictureMiddleware, validateBody(UploadImageBody), UploadImage)

// Projects

router.post("/api/createProject", validateBody(CreateProjectBody), auth("user"), CreateProject)
router.post("/api/editProject", validateBody(EditProjectBody), auth("user"), EditProject)
router.post("/api/deleteProject", validateBody(DeleteProjectBody), auth("user"), DeleteProject)
router.post("/api/editProjectPermissions", validateBody(EditProjectPermissionsBody), auth("user"), EditProjectPermissions)
router.post("/api/getPublicProjects", auth("none"), GetPublicProjects)
router.post("/api/getAllProjects", auth("user"), GetAllProjects)
router.post("/api/getProject", validateBody(GetProjectBody), auth("none"), GetProject)

// Sub clients

router.post("/api/createSubClient", validateBody(CreateSubClientBody), auth("user"), CreateSubClient)
router.post("/api/editSubClient", validateBody(EditSubClientBody), auth("user"), EditSubClient)
router.post("/api/deleteSubClient", validateBody(DeleteSubClientBody), auth("user"), DeleteSubClient)
router.post("/api/getAllSubClients", auth("admin"), GetAllSubClients)
router.post("/api/getProjectSubClients", validateBody(GetProjectSubClientsBody), auth("user"), GetProjectSubClients)
router.post("/api/getSubClient", validateBody(GetSubClientBody), auth("user"), GetSubClient)

