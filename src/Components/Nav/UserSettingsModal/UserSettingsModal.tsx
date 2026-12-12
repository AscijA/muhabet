import React, { useEffect, useRef, useState } from 'react';
import styles from "./UserSettingsModal.module.scss";
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { removeUserProfileImage, deleteUserAccount, getUserProfileImage, signOutUser, uploadProfileImage } from 'src/Helpers/UserUtils';
import { resetChatState, setShowDefaultImage } from '../../../store/chatSlice';
import { resetUser, updateUser } from '../../../store/userSlice';
import userIcon from "../../../assets/user.svg";
import ConfirmationWindow from '../../Common/ConfirmationWindow/ConfirmationWindow';
import SettingsItem from '../../Common/SettingsItem/SettingsItem';
import { RootState, AppDispatch } from 'src/store/store';
import { authServices } from 'src/app/authServices';

const UserSettingsModal: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  let currentUser = useSelector((state: RootState) => state.user);
  const showDefaultImage = useSelector((state: RootState) => state.chat.showDefaultImage);

  const [showConfirmWindowLogOut, setDisplayConfirmLogOut] = useState(false);
  const [showConfirmWindowDeleteImage, setDisplayConfirmDeleteImage] = useState(false);
  const [showConfirmWindowDeleteAcc, setDisplayConfirmDeleteAcc] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getUserProfileImage(currentUser.uid, dispatch, updateUser, setShowDefaultImage);
  }, [currentUser.uid, dispatch]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      uploadProfileImage(currentUser.uid, file, dispatch, updateUser, setShowDefaultImage)
        .then(error => setProfileError(error || ""));
    }
  };

  return (
    <>
      <div className={ styles.outerContainer }>
        <div className={ styles.profileContainer + (showDefaultImage ? " " + styles.noProfileBG : "") }>
          <input
            type="file"
            accept="image/*"
            onChange={ handleFileChange }
            ref={ fileInputRef }
            style={ { display: 'none' } }
          />
          <img src={ !showDefaultImage ? currentUser.profilePic : userIcon } alt="Profile" className={ styles.profilePic } onClick={ () => fileInputRef.current?.click() } />
        </div>
        <div className={ styles.email }>
          { currentUser.email }
        </div>
        { profileError && <div role="alert">{ profileError }</div> }
        { !currentUser.emailVerified && <div role="status">Verify your email before starting a conversation.</div> }
        { accountNotice && <div role="status">{ accountNotice }</div> }
        <div className={ styles.buttonsContainer }>
          { !currentUser.emailVerified && <SettingsItem title="Send verification email" onClick={ async () => {
            const result = await authServices.auth.sendEmailVerification();
            setAccountNotice(result.ok ? "Verification email sent." : "Could not send verification email.");
          } } /> }
          <SettingsItem title="Hide me from email search" onClick={ async () => {
            const result = await authServices.auth.setDiscoverability(false);
            setAccountNotice(result.ok ? "Your account is now hidden from email search." : "Could not update privacy preference.");
          } } />
          <SettingsItem title="Toggle Theme (Light/Dark)" onClick={ () => {
            const current = document.documentElement.getAttribute('data-theme');
            const next = current === 'light' ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', next);
            localStorage.setItem('theme', next);
          } } />
          <SettingsItem title="Log Out" onClick={ () => setDisplayConfirmLogOut(true) } />
          <SettingsItem title="Remove Profile Image" onClick={ () => setDisplayConfirmDeleteImage(true) } />
          <SettingsItem title="Delete Account" onClick={ () => setDisplayConfirmDeleteAcc(true) } color="red" />
        </div>
      </div>

      { showConfirmWindowLogOut &&
        (<ConfirmationWindow
          text="Are you sure you want to Log Out?"
          buttons={ [
            { text: "Yes", onClick: () => signOutUser(dispatch, resetUser, resetChatState, navigate) },
            { text: "No", onClick: () => setDisplayConfirmLogOut(false) }
          ] }
          handleToggleModal={ () => setDisplayConfirmLogOut(false) }
        />) }

      { showConfirmWindowDeleteImage &&
        (<ConfirmationWindow
          text="Are you sure you want to remove Your profile picture?"
          buttons={ [
            { text: "Yes", onClick: () => removeUserProfileImage(currentUser.uid, dispatch, updateUser, setShowDefaultImage) },
            { text: "No", onClick: () => setDisplayConfirmDeleteImage(false) }
          ] }
          handleToggleModal={ () => setDisplayConfirmDeleteImage(false) }
        />) }

      { showConfirmWindowDeleteAcc &&
        (<ConfirmationWindow
          text="Are you sure you want to Delete Your Account? This action cannot be undone."
          buttons={ [
            { text: "Yes", onClick: () => deleteUserAccount(dispatch, resetUser, resetChatState, navigate) },
            { text: "No", onClick: () => setDisplayConfirmDeleteAcc(false) }
          ] }
          handleToggleModal={ () => setDisplayConfirmDeleteAcc(false) }
        />) }
    </>
  );
};

export default UserSettingsModal;
