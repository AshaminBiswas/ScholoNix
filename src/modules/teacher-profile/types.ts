export type ProfileGender = "Female" | "Male" | "Other";
export type ProfileBloodGroup = "O+" | "O-" | "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-";
export type ProfileMaritalStatus = "Married" | "Single" | "Prefer not to say";

export interface TeacherProfileActivityDTO {
  id: string;
  title: string;
  description: string;
  dateLabel: string;
  createdAt: string;
}

export interface TeacherProfileDTO {
  userId: string;
  role: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxPhotoBytes: number;
  };
  avatarUrl: string | null;
  personal: {
    fullName: string;
    dob: string;
    gender: ProfileGender;
    bloodGroup: ProfileBloodGroup;
    maritalStatus: ProfileMaritalStatus;
    currentAddress: string;
  };
  contact: {
    phone: string;
    email: string;
    emergencyContact: string;
    permanentAddress: string;
  };
  employment: {
    employeeId: string;
    designation: string;
    department: string;
    joiningDate: string;
    subjects: string[];
    assignedClasses: string[];
  };
  activity: TeacherProfileActivityDTO[];
  updatedAt: string | null;
}
